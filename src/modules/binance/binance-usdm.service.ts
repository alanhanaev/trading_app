import { Injectable, Logger } from '@nestjs/common';
import { MultiAssetModeResponse, SymbolPrice, USDMClient } from 'binance';
import Big from 'big.js';
import { BinanceApiService } from 'src/modules/binance/binance-api.service';
import {
  CancelAllOpenOrdersResult,
  FundingRateHistory,
  FuturesAccountBalance,
  FuturesExchangeInfo,
  FuturesPositionTrade,
  FuturesPositionV3,
  ModeChangeResult,
  NewFuturesOrderParams,
  NewOrderResult,
  OrderResult,
  PositionModeParams,
  PositionModeResponse,
  SetLeverageResult,
  SymbolConfig,
  UserForceOrder,
} from 'binance/lib/types/futures';
import {
  BasicSymbolPaginatedParams,
  BasicSymbolParam,
  GetOrderParams,
  Kline,
  KlinesParams,
  SymbolFromPaginatedRequestFromId,
} from 'binance/lib/types/shared';

@Injectable()
export class BinanceUsdmService {
  private readonly logger = new Logger(BinanceUsdmService.name);
  readonly binanceClient: USDMClient;
  private readonly symbol: string = 'ETHUSDT';

  constructor(private binanceApiService: BinanceApiService) {
    this.binanceClient = this.binanceApiService.getUSDMClient();
  }

  async getSymbolPriceTicker(params: {
    symbol: string;
  }): Promise<SymbolPrice | SymbolPrice[]> {
    return await this.binanceClient.getSymbolPriceTicker(params);
  }

  async testConnectivity(): Promise<object> {
    return await this.binanceClient.testConnectivity();
  }

  async submitNewOrder(params: NewFuturesOrderParams): Promise<NewOrderResult> {
    return await this.binanceClient.submitNewOrder(params);
  }

  async setLeverage(
    symbol: string,
    leverage: number,
  ): Promise<SetLeverageResult> {
    return await this.binanceClient.setLeverage({
      symbol,
      leverage,
    });
  }

  async setPositionMode(
    dualSidePosition: 'true' | 'false',
  ): Promise<ModeChangeResult> {
    return await this.binanceClient.setPositionMode({
      dualSidePosition,
    });
  }

  async cancelAllOpenOrders(params: {
    symbol: string;
  }): Promise<CancelAllOpenOrdersResult> {
    return await this.binanceClient.cancelAllOpenOrders(params);
  }

  async getCurrentPositionMode(): Promise<PositionModeResponse> {
    return await this.binanceClient.getCurrentPositionMode();
  }

  async setMarginType(
    symbol: string,
    marginType: 'ISOLATED' | 'CROSSED',
  ): Promise<ModeChangeResult> {
    return await this.binanceClient.setMarginType({
      symbol,
      marginType,
    });
  }

  async setMultiAssetsMode(
    multiAssetsMargin: 'false' | 'true',
  ): Promise<ModeChangeResult> {
    return await this.binanceClient.setMultiAssetsMode({
      multiAssetsMargin,
    });
  }

  async getMultiAssetsMode(): Promise<MultiAssetModeResponse> {
    return await this.binanceClient.getMultiAssetsMode();
  }

  async getBalanceV3(): Promise<FuturesAccountBalance[]> {
    return await this.binanceClient.getBalanceV3();
  }

  async getFuturesSymbolConfig(symbol: string): Promise<SymbolConfig[]> {
    return await this.binanceClient.getFuturesSymbolConfig({ symbol });
  }

  async getPositionsV3(symbol: string): Promise<FuturesPositionV3[]> {
    return await this.binanceClient.getPositionsV3({ symbol });
  }

  async getExchangeInfo(): Promise<FuturesExchangeInfo> {
    return await this.binanceClient.getExchangeInfo();
  }

  async getKlines(params: KlinesParams): Promise<Kline[]> {
    return await this.binanceClient.getKlines(params);
  }

  async getOrder(params: GetOrderParams): Promise<OrderResult> {
    return await this.binanceClient.getOrder(params);
  }

  async getAccountTrades(
    params: SymbolFromPaginatedRequestFromId & {
      orderId?: number;
    },
  ): Promise<FuturesPositionTrade[]> {
    return await this.binanceClient.getAccountTrades(params);
  }

  async getFundingRateHistory(
    params?: Partial<BasicSymbolPaginatedParams>,
  ): Promise<FundingRateHistory[]> {
    return await this.binanceClient.getFundingRateHistory(params);
  }
}
