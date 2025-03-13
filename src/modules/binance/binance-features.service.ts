import { Injectable, Logger } from '@nestjs/common';
import { MultiAssetModeResponse, SymbolPrice, USDMClient } from 'binance';
import Big from 'big.js';
import { BinanceApiService } from 'src/modules/binance/binance-api.service';
import {
  FuturesAccountBalance,
  FuturesExchangeInfo,
  FuturesPositionV3,
  ModeChangeResult,
  NewFuturesOrderParams,
  NewOrderResult,
  PositionModeParams,
  PositionModeResponse,
  SymbolConfig,
  UserForceOrder,
} from 'binance/lib/types/futures';
import { BasicSymbolParam } from 'binance/lib/types/shared';

@Injectable()
export class BinanceFeaturesService {
  private readonly logger = new Logger(BinanceFeaturesService.name);
  private readonly binanceClient: USDMClient;
  private readonly symbol: string = 'ETHUSDT';

  constructor(private binanceApiService: BinanceApiService) {
    this.binanceClient = this.binanceApiService.getUSDMClient();
  }

  async getSymbolPriceTicker(
    params: Partial<BasicSymbolParam>,
  ): Promise<SymbolPrice | SymbolPrice[]> {
    return await this.binanceClient.getSymbolPriceTicker(params);
  }

  async submitNewOrder(params: NewFuturesOrderParams): Promise<NewOrderResult> {
    return await this.binanceClient.submitNewOrder(params);
  }

  async setLeverage(symbol: string, leverage: number) {
    await this.binanceClient.setLeverage({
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
}
