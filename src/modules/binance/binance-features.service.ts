import { Injectable, Logger } from '@nestjs/common';
import { MultiAssetModeResponse, SymbolPrice, USDMClient } from 'binance';
import Big from 'big.js';
import { BinanceApiService } from 'src/modules/binance/binance-api.service';

@Injectable()
export class BinanceFeaturesService {
  private readonly logger = new Logger(BinanceFeaturesService.name);
  private readonly binanceClient: USDMClient;
  private readonly symbol: string = 'ETHUSDT';

  constructor(private binanceApiService: BinanceApiService) {
    this.binanceClient = this.binanceApiService.getUSDMClient();
  }

  async buyFeatures(usdtAmount: string) {
    const ticker: SymbolPrice | SymbolPrice[] =
      await this.binanceClient.getSymbolPriceTicker({
        symbol: this.symbol,
      });

    const price = Array.isArray(ticker) ? ticker[0].price : ticker.price;

    // Указывается количество в ETH, а не USDT
    // Должна быть указана цена уже с учетом плеча
    const quantity = +new Big(usdtAmount).div(price).toFixed(3);

    const res = await this.binanceClient.submitNewOrder({
      symbol: this.symbol,
      type: 'MARKET',
      side: 'BUY',
      quantity: quantity,
    });
    console.log('buyFeatures', res);
  }

  async setFutureLeverageFor(leverage: number) {
    await this.binanceClient.setLeverage({
      symbol: this.symbol,
      leverage,
    });
  }

  async setFutureIsolated() {
    await this.binanceClient.setMarginType({
      symbol: this.symbol,
      marginType: 'ISOLATED',
    });
  }

  async setMultiAssetsMode() {
    const mode: MultiAssetModeResponse =
      await this.binanceClient.getMultiAssetsMode();

    if (mode.multiAssetsMargin) {
      await this.binanceClient.setMultiAssetsMode({
        multiAssetsMargin: 'false',
      });
    }
  }

  // async sellFeaturesForMarket() {
  //   this.binanceClient.
  // }

  async cronTask() {
    try {
      // await this.setMultiAssetsMode();
      await this.setFutureLeverageFor(10);
      await this.setFutureIsolated();
      // await this.buyFeatures('25');
    } catch (error: any) {
      this.logger.error(error);
    }
  }
}
