import { Injectable, Logger } from '@nestjs/common';
import { BinanceSpotService } from 'src/modules/binance/binance-spot.service';
import { PbmStrategyDbService } from 'src/modules/db/pmb-strategy-db.service';
import { TelegramService } from 'src/modules/telegram/telegram.service';
import config from 'src/config';
import { Kline, OrderResponseFull } from 'binance';
import Big from 'big.js';
import * as dayjs from 'dayjs';
import {
  AllCoinsInformationResponse,
  ExchangeInfo,
  OrderFill,
  SymbolExchangeInfo,
} from 'binance/lib/types/spot';
import {
  SymbolLotSizeFilter,
  SymbolPriceFilter,
} from 'binance/lib/types/shared';
import { PbmStatus, PbmStrategy } from '../db/schemas/pbm-strategy.schema';
import { EnabledOnly } from '../../common/decorators/enabled-only';

@Injectable()
export class PmarpBbwpMacdStrategyService {
  private readonly logger = new Logger(PmarpBbwpMacdStrategyService.name);
  maxPrecision = 8;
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
  baseAssetMinValue = config.strategies.pbmSpot.baseAssetMinValue;
  quoteAssetMinValue = config.strategies.pbmSpot.quoteAssetMinValue;

  constructor(
    private binanceService: BinanceSpotService,
    private pbmDbService: PbmStrategyDbService,
    private tgService: TelegramService,
  ) {}

  @EnabledOnly()
  async checkTasksForPhase1() {
    const areActiveTradingDeals = await this.pbmDbService.exists({
      status: 'HOLDING',
    });

    if (!areActiveTradingDeals) {
      await this.binanceService.testConnectivity();

      const klines: Kline[] = await this.binanceService.getKlines(
        this.symbol,
        '15m',
      );
      const { volumes, closePrices } = this.volumesAndClosesFromKlines(klines);
      const doWeNeedToTradePhase1 = this.doWeNeedToTradePhase1(
        volumes,
        closePrices,
      );
      if (doWeNeedToTradePhase1) {
        if (this.side === 'SELL') {
          await this.executeTradePhase1Sell();
        }
        if (this.side === 'BUY') {
          await this.executeTradePhase1Buy();
        }
      }
    }
  }

  @EnabledOnly()
  async checkTasksForPhase2() {
    const areActiveTradingDeals = await this.pbmDbService.exists({
      status: 'HOLDING',
    });

    if (areActiveTradingDeals) {
      await this.binanceService.testConnectivity();

      await this.handleActiveTradingDeals();
    }
  }

  async handleActiveTradingDeals() {
    const activeTradingDeals: PbmStrategy[] = await this.pbmDbService.findAll({
      status: 'HOLDING',
    });
    for (const deal of activeTradingDeals) {
      const isExitTime = dayjs(deal.phase1WorkingTime)
        .add(this.exitDurationMinutes, 'minute')
        .isBefore(dayjs());
      if (isExitTime) {
        if (deal.phase1Side === 'SELL') {
          await this.executeTradePhase2Buy(deal);
          break;
        }
        if (this.side === 'BUY') {
          await this.executeTradePhase2Sell(deal);
          break;
        }
      }
    }
  }

  async executeTradePhase2Buy(deal: PbmStrategy) {
    const balances: AllCoinsInformationResponse[] =
      await this.binanceService.getBalances();
    const quoteAssetInfo = balances.find(
      (item: AllCoinsInformationResponse) => item.coin === this.quoteAsset,
    );
    const isEnoughBalance = new Big(quoteAssetInfo.free).gte(
      deal.phase1ReceivedQuoteAmount,
    );

    if (!isEnoughBalance) {
      const errorMessage = `Is not enough balance in phase 2. Deal id=${deal.id}, free balance=${quoteAssetInfo.free} ${this.quoteAsset}, required balance=${deal.phase1ReceivedQuoteAmount} ${this.quoteAsset}`;
      await this.pbmDbService.update(
        deal._id as string,
        { status: PbmStatus.Error },
        { errorMessages: errorMessage },
      );
      this.logger.error(errorMessage);
      this.sendTgMessageError(errorMessage);
      return;
    }

    const decimals: number = await this.getDecimalsForBuy();

    const quoteAssetAmount = new Big(deal.phase1ReceivedQuoteAmount).toFixed(
      decimals,
      Big.roundDown,
    );

    const order: OrderResponseFull =
      await this.binanceService.buyBaseAssetMarket({
        symbol: this.symbol,
        quoteAssetAmount,
      });

    const { feesAmount } = this.sumUpCommissions(order.fills, order.side);

    const phase2ReceivedBaseAmount = new Big(order.executedQty)
      .sub(feesAmount)
      .toFixed(this.maxPrecision);

    const doc = await this.pbmDbService.update(deal._id as string, {
      status: PbmStatus.Finished,
      phase2OrderId: order.orderId,
      phase2Type: order.type,
      phase2WorkingTime: order.workingTime,
      phase2Side: order.side,
      phase2OrigBaseAssetAmount: deal.phase1ReceivedQuoteAmount,
      phase2ReceivedBaseAmount,
    });
    this.logger.log('doc', doc);
    this.sendTgMessageSuccessTradePhase2({
      side: order.side,
      symbol: this.symbol,
      receivedAmount: phase2ReceivedBaseAmount,
      receivedAsset: this.baseAsset,
      orderId: order.orderId,
      timestamp: order.workingTime,
    });
  }

  async executeTradePhase2Sell(deal: PbmStrategy) {
    const balances: AllCoinsInformationResponse[] =
      await this.binanceService.getBalances();
    const baseAssetInfo = balances.find(
      (item: AllCoinsInformationResponse) => item.coin === this.baseAsset,
    );
    const isEnoughBalance = new Big(baseAssetInfo.free).gte(
      deal.phase1ReceivedBaseAmount,
    );

    if (!isEnoughBalance) {
      const errorMessage = `Is not enough balance in phase 2. Deal id=${deal.id}, free balance=${baseAssetInfo.free} ${this.baseAsset}, required balance=${deal.phase1ReceivedBaseAmount} ${this.baseAsset}`;
      await this.pbmDbService.update(
        deal._id as string,
        { status: PbmStatus.Error },
        { errorMessages: errorMessage },
      );
      this.logger.error(errorMessage);
      this.sendTgMessageError(errorMessage);
      return;
    }

    const decimals: number = await this.getDecimalsForSell();

    const baseAssetAmount = new Big(deal.phase1ReceivedBaseAmount).toFixed(
      decimals,
      Big.roundDown,
    );

    const order: OrderResponseFull =
      await this.binanceService.sellBaseAssetMarket({
        symbol: this.symbol,
        baseAssetAmount,
      });

    const { feesAmount } = this.sumUpCommissions(order.fills, order.side);

    const phase2ReceivedQuoteAmount = new Big(order.cummulativeQuoteQty)
      .sub(feesAmount)
      .toFixed(this.maxPrecision);

    const doc = await this.pbmDbService.update(deal._id as string, {
      status: PbmStatus.Finished,
      phase2OrderId: order.orderId,
      phase2Type: order.type,
      phase2WorkingTime: order.workingTime,
      phase2Side: order.side,
      phase2OrigBaseAssetAmount: baseAssetAmount,
      phase2ReceivedQuoteAmount,
    });
    this.logger.log('doc', doc);
    this.sendTgMessageSuccessTradePhase2({
      side: order.side,
      symbol: this.symbol,
      receivedAmount: phase2ReceivedQuoteAmount,
      receivedAsset: this.quoteAsset,
      orderId: order.orderId,
      timestamp: order.workingTime,
    });
  }

  async executeTradePhase1Sell(): Promise<PbmStrategy> {
    const balances: AllCoinsInformationResponse[] =
      await this.binanceService.getBalances();
    const baseAssetInfo = balances.find(
      (item: AllCoinsInformationResponse) => item.coin === this.baseAsset,
    );

    const amount =
      this.assetValueType === 'percent'
        ? new Big(baseAssetInfo.free)
            .times(new Big(this.baseAssetValue).div(100))
            .toFixed(this.maxPrecision, Big.roundDown)
        : this.baseAssetValue;

    const isEnoughBalance =
      new Big(baseAssetInfo.free).gte(this.baseAssetMinValue) &&
      new Big(baseAssetInfo.free).gte(amount) &&
      new Big(amount).gte(this.baseAssetMinValue);

    if (!isEnoughBalance) {
      const errorText = 'Is not enough balance for selling in phase 1';
      this.logger.error(errorText);
      this.sendTgMessageError(errorText);
      return;
    }

    const decimals: number = await this.getDecimalsForSell();

    const baseAssetAmount = new Big(amount).toFixed(decimals, Big.roundDown);

    const order: OrderResponseFull =
      await this.binanceService.sellBaseAssetMarket({
        symbol: this.symbol,
        baseAssetAmount,
      });

    const { feesAmount } = this.sumUpCommissions(order.fills, order.side);

    const phase1ReceivedQuoteAmount = new Big(order.cummulativeQuoteQty)
      .sub(feesAmount)
      .toFixed(this.maxPrecision);

    const doc = await this.pbmDbService.create({
      status: PbmStatus.Holding,
      baseAsset: this.baseAsset,
      quoteAsset: this.quoteAsset,
      phase1OrderId: order.orderId,
      phase1Type: order.type,
      phase1Side: order.side,
      phase1WorkingTime: order.workingTime,
      phase1OrigBaseAssetAmount: baseAssetAmount,
      phase1ReceivedQuoteAmount,
    });
    this.logger.log('doc', doc);
    this.sendTgMessageSuccessTradePhase1({
      side: order.side,
      symbol: this.symbol,
      spentAmount: baseAssetAmount,
      spentAsset: this.baseAsset,
      receivedAmount: phase1ReceivedQuoteAmount,
      receivedAsset: this.quoteAsset,
      orderId: order.orderId,
      timestamp: order.workingTime,
    });
    return doc;
  }

  async executeTradePhase1Buy(): Promise<PbmStrategy> {
    const balances: AllCoinsInformationResponse[] =
      await this.binanceService.getBalances();
    const quoteAssetInfo = balances.find(
      (item: AllCoinsInformationResponse) => item.coin === this.quoteAsset,
    );

    const amount: string =
      this.assetValueType === 'percent'
        ? new Big(quoteAssetInfo.free)
            .times(new Big(this.quoteAssetValue).div(100))
            .toFixed(this.maxPrecision, Big.roundDown)
        : this.quoteAssetValue;

    const isEnoughBalance =
      new Big(quoteAssetInfo.free).gte(this.quoteAssetMinValue) &&
      new Big(quoteAssetInfo.free).gte(amount) &&
      new Big(amount).gte(this.quoteAssetMinValue);

    if (!isEnoughBalance) {
      const errorText = 'Is not enough balance for buying in phase 1';
      this.logger.error(errorText);
      this.sendTgMessageError(errorText);
      return;
    }

    const decimals: number = await this.getDecimalsForBuy();

    const quoteAssetAmount = new Big(amount).toFixed(decimals, Big.roundDown);

    const order: OrderResponseFull =
      await this.binanceService.buyBaseAssetMarket({
        symbol: this.symbol,
        quoteAssetAmount,
      });

    const { feesAmount } = this.sumUpCommissions(order.fills, order.side);

    const phase1ReceivedBaseAmount = new Big(order.executedQty)
      .sub(feesAmount)
      .toFixed(this.maxPrecision);

    const doc = await this.pbmDbService.create({
      baseAsset: this.baseAsset,
      quoteAsset: this.quoteAsset,
      status: PbmStatus.Holding,
      phase1Type: order.type,
      phase1OrderId: order.orderId,
      phase1Side: order.side,
      phase1WorkingTime: order.workingTime,
      phase1OrigQuoteAssetAmount: quoteAssetAmount,
      phase1ReceivedBaseAmount,
    });
    this.logger.log('doc', doc);
    this.sendTgMessageSuccessTradePhase1({
      side: order.side,
      symbol: this.symbol,
      spentAmount: quoteAssetAmount,
      spentAsset: this.quoteAsset,
      receivedAmount: phase1ReceivedBaseAmount,
      receivedAsset: this.baseAsset,
      orderId: order.orderId,
      timestamp: order.workingTime,
    });
    return doc;
  }

  // TODO Remove this test code
  async testStrategies() {
    // Test For Sell/Short strategy
    // const deal: PbmStrategy = await this.executeTradePhase1Sell();
    // await new Promise((resolve) => setTimeout(resolve, 5000));
    // if (deal) {
    //   await this.executeTradePhase2Buy(deal);
    // }
    // Test For Buy/Long strategy
    // const deal2: PbmStrategy = await this.executeTradePhase1Buy();
    // await new Promise((resolve) => setTimeout(resolve, 5000));
    // if (deal2) {
    //   await this.executeTradePhase2Sell(deal2);
    // }
  }

  /** Used for describing how many symbols we are able to specify for selling operation.
   * For example number 0.0004 has 4 decimals, number 0.1 only 1 decimal */
  async getDecimalsForSell(): Promise<number> {
    const getExchangeInfo: ExchangeInfo =
      await this.binanceService.getExchangeInfo([this.symbol]);
    const lotSizeFilter: SymbolLotSizeFilter = this.getLotSizeFilter(
      getExchangeInfo,
      this.symbol,
    );
    const decimals: number = this.getDecimals(
      lotSizeFilter.stepSize.toString(),
    );
    return decimals;
  }

  /** Used for describing how many symbols we are able to specify for buying operation.
   * For example number 0.0004 has 4 decimals, number 0.1 only 1 decimal */
  async getDecimalsForBuy(): Promise<number> {
    const getExchangeInfo: ExchangeInfo =
      await this.binanceService.getExchangeInfo([this.symbol]);

    const symbolPriceFilter: SymbolPriceFilter = this.getPriceFilter(
      getExchangeInfo,
      this.symbol,
    );

    const decimals: number = this.getDecimals(
      symbolPriceFilter.tickSize.toString(),
    );
    return decimals;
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

  /** Sum up commissions from order fills */
  sumUpCommissions(
    fills: OrderFill[],
    side: 'SELL' | 'BUY',
  ): { feesAmount: string; feesAsset: string } {
    const feesAsset = side === 'SELL' ? this.quoteAsset : this.baseAsset;
    let sum = new Big(0);
    for (const fill of fills) {
      sum = sum.add(fill.commission);
    }
    return {
      feesAsset,
      feesAmount: sum.toFixed(10),
    };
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

  sendTgMessageSuccessTradePhase1({
    side,
    symbol,
    spentAmount,
    spentAsset,
    receivedAmount,
    receivedAsset,
    orderId,
    timestamp,
  }: {
    side: 'SELL' | 'BUY';
    symbol: string;
    spentAmount: string;
    spentAsset: string;
    receivedAmount: string;
    receivedAsset: string;
    orderId: number;
    timestamp: number;
  }) {
    const sideEmoji = side === 'BUY' ? '\u{1F4C8}' : '\u{1F4C9}';
    const timeFormatted = dayjs(timestamp).format('MMMM D, YYYY h:mm A');
    const sideFormatted =
      side.toLocaleLowerCase().charAt(0).toUpperCase() +
      side.toLocaleLowerCase().slice(1);

    const text =
      `${sideEmoji} <b>Phase 1 - ${sideFormatted} and holding</b>\n\n` +
      `On spot ${symbol}\n` +
      `Spent amount: ${spentAmount} ${spentAsset}\n` +
      `Received amount: ${receivedAmount} ${receivedAsset}\n` +
      `Order id: ${orderId} \n` +
      `Time: ${timeFormatted} UTC`;
    this.tgService.sendMessage(text);
  }

  sendTgMessageSuccessTradePhase2({
    side,
    symbol,
    receivedAmount,
    receivedAsset,
    orderId,
    timestamp,
  }: {
    side: 'SELL' | 'BUY';
    symbol: string;
    receivedAmount: string;
    receivedAsset: string;
    orderId: number;
    timestamp: number;
  }) {
    const sideEmoji = side === 'BUY' ? '\u{1F4C8}' : '\u{1F4C9}';
    const timeFormatted = dayjs(timestamp).format('MMMM D, YYYY h:mm A');
    const sideFormatted =
      side.toLocaleLowerCase().charAt(0).toUpperCase() +
      side.toLocaleLowerCase().slice(1);

    const text =
      `${sideEmoji} <b>Phase 2 - ${sideFormatted} and finish</b>\n\n` +
      `On spot ${symbol}\n` +
      `Received amount: ${receivedAmount} ${receivedAsset}\n` +
      `Order id: ${orderId} \n` +
      `Time: ${timeFormatted} UTC`;
    this.tgService.sendMessage(text);
  }

  sendTgMessageError(errorMessage: string) {
    const text = `\u{2757} Error\n\n` + errorMessage;
    this.tgService.sendSystemMessage(text);
  }

  sendTgMessageTradingTriggered(bbwp: number, pmarp: number, macd: number) {
    const text =
      `\u{2705} The conditions coincided, trading was triggered\n\n` +
      `BBWP: ${bbwp}\n` +
      `PMARP: ${pmarp}\n` +
      `MACD: ${macd}\n`;
    this.tgService.sendMessage(text);
  }

  doWeNeedToTradePhase1(volumes: number[], closePrices: number[]): boolean {
    const pmarp: number = this.calculate_PMARP(
      closePrices,
      volumes,
      this.paramVWMA,
      this.paramPMARP,
    );

    const bbwp: number = this.calculate_BBWP(
      closePrices,
      this.paramSMA,
      this.paramBWWP,
    );

    const ewm21: number[] = this.ewmAdjustTrue(closePrices, 21);

    const ewm55: number[] = this.ewmAdjustTrue(closePrices, 55);

    const macd: number[] = ewm21.map((value, index) => value - ewm55[index]);

    const latestMACD: number = macd[macd.length - 1];

    this.logger.log('Calculated values', { bbwp, pmarp, latestMACD });

    // Если BBWP < 35 и PMARP < 15 и если macd(value) > 0, В этот момент продаем ETH и покупаем обратно через 3 часа
    const doWeeNeed = bbwp < 35 && pmarp < 15 && latestMACD > 0;

    if (doWeeNeed) {
      this.sendTgMessageTradingTriggered(bbwp, pmarp, latestMACD);
    }
    return doWeeNeed;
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
