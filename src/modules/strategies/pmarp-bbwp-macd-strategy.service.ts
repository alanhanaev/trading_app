import { Injectable, Logger } from '@nestjs/common';
import { BinanceSpotService } from 'src/modules/binance/binance-spot.service';
import { PbmStrategyDbService } from 'src/modules/db/pmb-strategy-db.service';
import config from 'src/config';
import { Kline, OrderResponseFull } from 'binance';
import Big from 'big.js';
import {
  AllCoinsInformationResponse,
  ExchangeInfo,
  SymbolExchangeInfo,
} from 'binance/lib/types/spot';
import {
  SymbolLotSizeFilter,
  SymbolPriceFilter,
} from 'binance/lib/types/shared';
import { PbmStatus } from '../db/schemas/pbm-strategy.schema';

@Injectable()
export class PmarpBbwpMacdStrategyService {
  private readonly logger = new Logger(PmarpBbwpMacdStrategyService.name);
  isEnabled = config.strategies.pbmSpot.isEnabled;
  paramVWMA = config.strategies.pbmSpot.paramVWMA;
  paramPMARP = config.strategies.pbmSpot.paramPMARP;
  paramSMA = config.strategies.pbmSpot.paramSMA;
  paramBWWP = config.strategies.pbmSpot.paramBWWP;
  exitDurationMinutes = config.strategies.pbmSpot.exitDurationMinutes;
  symbol = config.strategies.pbmSpot.symbol;
  baseAsset = config.strategies.pbmSpot.baseAsset;
  quoteAsset = config.strategies.pbmSpot.quoteAsset;
  assetValueType = config.strategies.pbmSpot.assetValueType;
  side = config.strategies.pbmSpot.side;
  baseAssetValue = config.strategies.pbmSpot.baseAssetValue;
  quoteAssetValue = config.strategies.pbmSpot.quoteAssetValue;

  constructor(
    private binanceService: BinanceSpotService,
    private pbmDbService: PbmStrategyDbService,
  ) {}

  async strategyTasksChecker() {
    if (!this.isEnabled) return;

    // TODO проверяем есть ли у нас уже покупки

    const klines: Kline[] = await this.binanceService.getKlines(
      'ETHUSDT',
      '15m',
    );

    const { volumes, closePrices } = this.volumesAndClosesFromKlines(klines);

    const doWeNeedToTradePhase1 = this.doWeNeedToTradePhase1(
      volumes,
      closePrices,
    );

    await this.executeTradePhase1();
    // TODO сделать если нет запущенных фаз, то есть в бд не хранится запись
    if (doWeNeedToTradePhase1) {
      await this.executeTradePhase1();
    }
  }

  async executeTradePhase1() {
    this.logger.log('executeTradePhase1');

    if (this.side === 'SELL') {
      await this.executeTradePhase1Sell();
    }
    if (this.side === 'BUY') {
      await this.executeTradePhase1Buy();
    }
  }

  async executeTradePhase1Sell() {
    const balances: AllCoinsInformationResponse[] =
      await this.binanceService.getBalances();
    const baseAssetInfo = balances.find(
      (item: AllCoinsInformationResponse) => item.coin === this.baseAsset,
    );
    const isEnoughBalance = new Big(baseAssetInfo.free).gte(
      this.baseAssetValue,
    );

    if (!isEnoughBalance) return;

    const getExchangeInfo: ExchangeInfo =
      await this.binanceService.getExchangeInfo([this.symbol]);

    const lotSizeFilter: SymbolLotSizeFilter = this.getLotSizeFilter(
      getExchangeInfo,
      this.symbol,
    );

    const decimals: number = this.getDecimals(
      lotSizeFilter.stepSize.toString(),
    );

    const amount =
      this.assetValueType === 'percent'
        ? this.baseAssetValue // TODO add calculating percent
        : this.baseAssetValue;

    const baseAssetAmount = new Big(amount).toFixed(decimals, Big.roundDown);

    const order: OrderResponseFull =
      await this.binanceService.sellBaseAssetMarket({
        symbol: this.symbol,
        baseAssetAmount,
      });

    const doc = await this.pbmDbService.createPbMStrategy({
      orderId: order.orderId,
      status: PbmStatus.Holding,
      type: order.type,
      baseAsset: this.baseAsset,
      quoteAsset: this.quoteAsset,
      side: order.side,
      origQty: order.origQty?.toString(),
      // @ts-expect-error binance library mismatch
      origQuoteOrderQty: order?.origQuoteOrderQty?.toString(), // eslint-disable-line
      executedQty: order.executedQty?.toString(),
      cummulativeQuoteQty: order.cummulativeQuoteQty?.toString(),
    });
    this.logger.log('doc', doc);
  }

  async executeTradePhase1Buy() {
    const balances: AllCoinsInformationResponse[] =
      await this.binanceService.getBalances();
    const quoteAssetInfo = balances.find(
      (item: AllCoinsInformationResponse) => item.coin === this.quoteAsset,
    );
    const isEnoughBalance = new Big(quoteAssetInfo.free).gte(
      this.quoteAssetValue,
    );

    if (!isEnoughBalance) return;

    const getExchangeInfo: ExchangeInfo =
      await this.binanceService.getExchangeInfo([this.symbol]);

    const symbolPriceFilter: SymbolPriceFilter = this.getPriceFilter(
      getExchangeInfo,
      this.symbol,
    );

    const decimals: number = this.getDecimals(
      symbolPriceFilter.tickSize.toString(),
    );

    const amount =
      this.assetValueType === 'percent'
        ? this.quoteAssetValue // TODO add calculating percent
        : this.quoteAssetValue;

    const quoteAssetAmount = new Big(amount).toFixed(decimals, Big.roundDown);

    const order: OrderResponseFull =
      await this.binanceService.buyBaseAssetMarket({
        symbol: this.symbol,
        quoteAssetAmount,
      });

    const doc = await this.pbmDbService.createPbMStrategy({
      orderId: order.orderId,
      status: PbmStatus.Holding,
      type: order.type,
      baseAsset: this.baseAsset,
      quoteAsset: this.quoteAsset,
      side: order.side,
      origQty: order.origQty?.toString(),
      // @ts-expect-error binance library mismatch
      origQuoteOrderQty: order?.origQuoteOrderQty?.toString(), // eslint-disable-line
      executedQty: order.executedQty?.toString(),
      cummulativeQuoteQty: order.cummulativeQuoteQty?.toString(),
    });
    this.logger.log('doc', doc);
  }

  /** Get decimals for lot size
   * @param stepSize Fro example stepSize='0.00010000', will return 4
   */
  getDecimals(stepSize: string): number {
    const parts = stepSize.split('.');
    if (parts.length < 2) return 0;
    // Убираем концевые нули из дробной части
    const fractional = parts[1].replace(/0+$/, '');
    return fractional.length;
  }

  /** Used for getting precision(filter.tickSize) for quote asset
   * @param exchangeInfo
   * @param symbol
   */
  getPriceFilter(
    exchangeInfo: ExchangeInfo,
    symbol: string,
  ): SymbolPriceFilter {
    const symbol_: SymbolExchangeInfo = exchangeInfo.symbols.find(
      (item) => item.symbol === symbol,
    );
    const filter: SymbolPriceFilter = symbol_.filters.find(
      (item) => item.filterType === 'PRICE_FILTER',
    );
    return filter;
  }

  /** Used for getting precision(filter.stepSize) for base asset
   * @param exchangeInfo
   * @param symbol
   */
  getLotSizeFilter(
    exchangeInfo: ExchangeInfo,
    symbol: string,
  ): SymbolLotSizeFilter {
    const symbol_: SymbolExchangeInfo = exchangeInfo.symbols.find(
      (item) => item.symbol === symbol,
    );
    const filter: SymbolLotSizeFilter = symbol_.filters.find(
      (item) => item.filterType === 'LOT_SIZE',
    );
    return filter;
  }

  doWeNeedToTradePhase1(volumes: number[], closePrices: number[]): boolean {
    const pmarp: number = this.calculate_PMARP(
      closePrices,
      volumes,
      config.strategies.pbmSpot.paramVWMA,
      config.strategies.pbmSpot.paramPMARP,
    );

    const bbwp: number = this.calculate_BBWP(
      closePrices,
      config.strategies.pbmSpot.paramSMA,
      config.strategies.pbmSpot.paramBWWP,
    );

    const ewm21: number[] = this.ewmAdjustTrue(closePrices, 21);

    const ewm55: number[] = this.ewmAdjustTrue(closePrices, 55);

    const macd: number[] = ewm21.map((value, index) => value - ewm55[index]);

    const latestMACD: number = macd[macd.length - 1];

    // Если BBWP < 35 и PMARP < 15 и если macd(value) > 0, В этот момент продаем ETH и покупаем обратно через 3 часа
    return bbwp < 35 && pmarp < 15 && latestMACD > 0;
  }

  volumesAndClosesFromKlines(klines: Kline[]): {
    volumes: number[];
    closePrices: number[];
  } {
    const volumes: number[] = klines.map(
      (kline: Kline) => +new Big(kline[5]).toFixed(6),
    );
    const closePrices: number[] = klines.map(
      (kline: Kline) => +new Big(kline[4]).toFixed(6),
    );
    return {
      volumes,
      closePrices,
    };
  }

  calculate_PMAR(
    closeList: number[],
    volumeList: number[],
    parameterVWMA: number,
  ): number[] {
    const closeVolumeMultiply: number[] = [];

    // Array preparation C * V
    for (let i = 0; i < closeList.length; i++) {
      closeVolumeMultiply.push(closeList[i] * volumeList[i]);
    }

    // Sum C * V at one window for parameterVWMA
    const closeVolumeMultiplySum: number[] = [];
    for (let i = 0; i < closeList.length; i++) {
      if (i >= parameterVWMA - 1) {
        const sliceCV = closeVolumeMultiply.slice(
          i - (parameterVWMA - 1),
          i + 1,
        );
        closeVolumeMultiplySum.push(sliceCV.reduce((a, b) => a + b, 0));
      }
    }

    // Sum V at one window for parameterVWMA
    const volumeSum: number[] = [];
    for (let i = 0; i < volumeList.length; i++) {
      if (i >= parameterVWMA - 1) {
        const sliceVol = volumeList.slice(i - (parameterVWMA - 1), i + 1);
        volumeSum.push(sliceVol.reduce((a, b) => a + b, 0));
      }
    }

    // Calculating VWMA for every bar, when there is enought data
    const listVWMA: number[] = [];
    for (let i = 0; i < volumeSum.length; i++) {
      listVWMA.push(closeVolumeMultiplySum[i] / volumeSum[i]);
    }

    // PMAR = VWMA / ClosePrice
    const slicedCloseList = closeList.slice(parameterVWMA - 1);

    const listPMAR: number[] = [];
    for (let i = 0; i < volumeSum.length; i++) {
      listPMAR.push(listVWMA[i] / slicedCloseList[i]);
    }

    return listPMAR;
  }

  percentile(sampleList: number[], item: number): number {
    const sortedSample = [...sampleList].sort((a, b) => a - b);
    const place = sortedSample.indexOf(item);
    return (place / sampleList.length) * 100;
  }

  ewmAdjustTrue(values: number[], span: number): number[] {
    if (!values.length) return [];

    const alpha = 2 / (span + 1);

    // eslint-disable-next-line
    const ewmArray: number[] = new Array(values.length).fill(NaN);

    let weightedSum = 0;
    let weightedFactor = 0;

    for (let i = 0; i < values.length; i++) {
      const x = values[i];
      // We are updating sum and factor
      weightedSum = weightedSum * (1 - alpha) + alpha * x;
      weightedFactor = weightedFactor * (1 - alpha) + alpha;
      // Summary EWM:
      ewmArray[i] = weightedSum / weightedFactor;
    }

    return ewmArray;
  }

  calculate_PMARP(
    closeList: number[],
    volumeList: number[],
    parameterVWMA: number,
    parameterPMARP: number,
  ): number {
    // Getting array PMAR
    const listPMAR = this.calculate_PMAR(closeList, volumeList, parameterVWMA);
    parameterVWMA = parameterVWMA - 1;

    const answerList: number[] = [];

    // Fill first elements like NaN (no data for procentile)
    for (let i = 0; i < parameterVWMA + parameterPMARP; i++) {
      answerList.push(NaN);
    }

    // Calculating PMARP (percentile) for every item, starting from (parameterVWMA+parameterPMARP)
    for (let i = parameterVWMA + parameterPMARP; i < listPMAR.length; i++) {
      const sampleList = listPMAR.slice(i - parameterPMARP, i);
      const p = this.percentile(sampleList, listPMAR[i - 1]);
      answerList.push(p);
    }

    // Return last available value
    return answerList[answerList.length - 1];
  }

  calculate_BBWP(
    closeList: number[],
    parameterSMA: number,
    parameterBBWP: number,
  ): number {
    parameterSMA = parameterSMA - 1;

    // Calculating Bollinger Band Width (BBW) = 4 * std / ClosePrice
    // std is counting for window parameterSMA
    const listBBW: number[] = [];
    for (let i = 0; i < closeList.length; i++) {
      if (i >= parameterSMA - 1) {
        const sample = closeList.slice(i - (parameterSMA - 1), i + 1);
        const mean = sample.reduce((acc, val) => acc + val, 0) / parameterSMA;
        const variance =
          sample.reduce((acc, val) => acc + (val - mean) ** 2, 0) /
          parameterSMA;
        const stddev = Math.sqrt(variance);

        listBBW.push((4 * stddev) / closeList[i]);
      }
    }

    // Now we are calculating BBW (BBWP)
    const answerList: number[] = [];
    for (let i = 0; i < parameterSMA + parameterBBWP; i++) {
      answerList.push(NaN);
    }

    for (let i = parameterSMA + parameterBBWP; i < listBBW.length; i++) {
      const sampleList = listBBW.slice(i - parameterBBWP, i);
      const p = this.percentile(sampleList, listBBW[i - 1]);
      answerList.push(p);
    }

    return answerList.slice(-1)[0];
  }
}
