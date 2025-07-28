import { Injectable, Logger } from '@nestjs/common';
import {
  Kline,
  MainClient,
  NewSpotOrderParams,
  OrderResponseFull,
} from 'binance';
import { BinanceApiService } from 'src/modules/binance/binance-api.service';
import { KlineInterval } from 'binance/lib/types/shared';
import {
  AllCoinsInformationResponse,
  ExchangeInfo,
  OrderRateLimitUsage,
} from 'binance/lib/types/spot';

@Injectable()
export class BinanceSpotService {
  private readonly logger = new Logger(BinanceSpotService.name);
  public readonly binanceClient: MainClient;

  constructor(private binanceApiService: BinanceApiService) {
    this.binanceClient = this.binanceApiService.getClient();
  }

  async testConnectivity(): Promise<object> {
    return await this.binanceClient.testConnectivity();
  }

  async getExchangeInfo(symbols?: string[]): Promise<ExchangeInfo> {
    return await this.binanceClient.getExchangeInfo({
      ...(symbols ? { symbols } : {}),
    });
  }

  async getOrderRateLimit(): Promise<OrderRateLimitUsage[]> {
    return await this.binanceClient.getOrderRateLimit();
  }

  async getBalances(): Promise<AllCoinsInformationResponse[]> {
    return await this.binanceClient.getBalances();
  }

  async getKlines(
    symbol: string,
    interval: KlineInterval,
    limit?: number,
  ): Promise<Kline[]> {
    return await this.binanceClient.getKlines({
      symbol,
      interval,
      ...(limit ? { limit } : {}),
    });
  }

  /** For buying, for ticker 'ETHUSDT' base asset will be 'ETH' */
  async buyBaseAssetMarket({
    symbol,
    baseAssetAmount,
    quoteAssetAmount,
  }: {
    symbol: string;
    baseAssetAmount?: string;
    quoteAssetAmount?: string;
  }): Promise<OrderResponseFull> {
    const order: NewSpotOrderParams = {
      symbol,
      ...(baseAssetAmount ? { quantity: +baseAssetAmount } : {}),
      ...(quoteAssetAmount ? { quoteOrderQty: +quoteAssetAmount } : {}),
      side: 'BUY',
      type: 'MARKET',
      newOrderRespType: 'FULL',
    };
    const orderResponseFull: OrderResponseFull =
      (await this.binanceClient.submitNewOrder(order)) as OrderResponseFull;
    return orderResponseFull;
  }

  /** For selling, for ticker 'ETHUSDT' base asset will be 'ETH' */
  async sellBaseAssetMarket({
    symbol,
    baseAssetAmount,
    quoteAssetAmount,
  }: {
    symbol: string;
    baseAssetAmount?: string;
    quoteAssetAmount?: string;
  }): Promise<OrderResponseFull> {
    const order: NewSpotOrderParams = {
      symbol,
      ...(baseAssetAmount ? { quantity: +baseAssetAmount } : {}),
      ...(quoteAssetAmount ? { quoteOrderQty: +quoteAssetAmount } : {}),
      side: 'SELL',
      type: 'MARKET',
      newOrderRespType: 'FULL',
    };
    const orderResponseFull: OrderResponseFull =
      (await this.binanceClient.submitNewOrder(order)) as OrderResponseFull;

    return orderResponseFull;
  }
}
