import { Injectable, Logger } from '@nestjs/common';
import { MultiAssetModeResponse, SymbolPrice, CoinMClient } from 'binance';
import Big from 'big.js';
import { BinanceApiService } from 'src/modules/binance/binance-api.service';
import {
  CancelAllOpenOrdersResult,
  FuturesAccountBalance,
  FuturesCoinMAccountBalance,
  FuturesExchangeInfo,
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
  BasicSymbolParam,
  GetOrderParams,
  Kline,
  KlinesParams,
} from 'binance/lib/types/shared';
import { PositionRisk } from 'binance/lib/types/coin';

@Injectable()
export class BinanceCoinmService {
  private readonly logger = new Logger(BinanceCoinmService.name);
  readonly binanceClient: CoinMClient;
  private readonly symbol: string = 'ETHUSDT';

  constructor(private binanceApiService: BinanceApiService) {
    this.binanceClient = this.binanceApiService.getCoinMClient();
  }

  async getSymbolPriceTicker(
    params: Partial<BasicSymbolParam>,
  ): Promise<SymbolPrice | SymbolPrice[]> {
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

  async cancelAllOpenOrders(params: {
    symbol: string;
  }): Promise<CancelAllOpenOrdersResult> {
    return await this.binanceClient.cancelAllOpenOrders(params);
  }

  // async setMultiAssetsMode(
  //   multiAssetsMargin: 'false' | 'true',
  // ): Promise<ModeChangeResult> {
  //   return await this.binanceClient.setMultiAssetsMode({
  //     multiAssetsMargin,
  //   });
  // }
  //
  // async getMultiAssetsMode(): Promise<MultiAssetModeResponse> {
  //   return await this.binanceClient.getMultiAssetsMode();
  // }
  //
  async getBalance(): Promise<FuturesCoinMAccountBalance[]> {
    return await this.binanceClient.getBalance();
  }

  //
  // async getFuturesSymbolConfig(symbol: string): Promise<SymbolConfig[]> {
  //   return await this.binanceClient.getFuturesSymbolConfig({ symbol });
  // }
  //
  async getPositions(): Promise<PositionRisk[]> {
    return await this.binanceClient.getPositions();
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
}
