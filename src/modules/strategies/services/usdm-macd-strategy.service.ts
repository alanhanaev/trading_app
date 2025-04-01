import { Injectable, Logger } from '@nestjs/common';
import { Deferred } from 'ts-deferred';
import { BinanceFeaturesService } from 'src/modules/binance/binance-features.service';
import config from 'src/config';
import {
  FuturesAccountBalance,
  FuturesExchangeInfo,
  FuturesPositionV3,
  FuturesSymbolExchangeInfo,
  OrderResult,
  PositionSide,
  SetLeverageResult,
} from 'binance/lib/types/futures';
import { Kline, SymbolLotSizeFilter } from 'binance/lib/types/shared';
import { CommonCalcService } from './common-calc.service';
import { SymbolPrice } from 'binance';
import Big from 'big.js';
import { MacdStrategyDbService } from '../../db/macd-strategy-db.service';
import { TelegramService } from '../../telegram/telegram.service';
import { MacdStatus, OrderType } from '../../db/schemas/macd-strategy.schema';
import * as dayjs from 'dayjs';
import { EnabledOnly } from '../../../common/decorators/enabled-only';

@Injectable()
export class UsdmMacdStrategyService {
  private readonly logger = new Logger(UsdmMacdStrategyService.name);
  isEnabled = config.strategies.macdFeatures.isEnabled;
  maxPrecision = 8;
  symbol = config.strategies.macdFeatures.symbol;
  baseAsset = config.strategies.macdFeatures.baseAsset;
  quoteAsset = config.strategies.macdFeatures.quoteAsset;
  marginAsset = config.strategies.macdFeatures.marginAsset;
  assetValueType = config.strategies.macdFeatures.assetValueType;
  marginAssetValue = config.strategies.macdFeatures.marginAssetValue;
  leverage = config.strategies.macdFeatures.leverage;
  timeoutBetweenTradingMin =
    config.strategies.macdFeatures.timeoutBetweenTradingMin;

  constructor(
    private binanceService: BinanceFeaturesService,
    private calc: CommonCalcService,
    private macdDbService: MacdStrategyDbService,
    private tgService: TelegramService,
  ) {}

  @EnabledOnly()
  async checkTasks() {
    try {
      await this.binanceService.testConnectivity();

      const klines: Kline[] = await this.binanceService.getKlines({
        symbol: this.symbol,
        interval: '4h',
      });
      const positions: FuturesPositionV3[] =
        await this.binanceService.getPositionsV3(this.symbol);

      const onlyOneSidePositions: boolean =
        this.areOnlyOneSidePositions(positions);
      if (!onlyOneSidePositions || positions.length > 1) {
        const errorMsg = `USDⓈ-M Futures - Error, were opened more then one side futures position or more then 2 positions opened ${this.symbol}`;
        this.logger.error(errorMsg);
        this.sendTgMessageError(errorMsg);
        return;
      }

      const { closePrices } = this.calc.volumesAndClosesFromKlines(klines);
      const sideToTrade: 'SHORT' | 'LONG' =
        this.calcPositionSideToTrade(closePrices);

      if (positions.length > 0) {
        const position: FuturesPositionV3 = positions[0];
        const timoutExceed = dayjs(position.updateTime)
          .add(this.timeoutBetweenTradingMin, 'minute')
          .isBefore(dayjs());

        if (position.positionSide !== sideToTrade && timoutExceed) {
          const success = await this.closePositions();
          if (success) {
            // @ts-ignore
            await this.openPosition(sideToTrade === 'LONG' ? 'BUY' : 'SELL');
          }
        }
      } else {
        // @ts-ignore
        await this.openPosition(sideToTrade === 'LONG' ? 'BUY' : 'SELL');
      }
    } catch (e) {
      this.logger.error(e);
      this.sendTgMessageError('USDⓈ-M Futures Error - Check it in logs');
    }
  }

  async openPosition(side: 'BUY' | 'SELL') {
    const settingsPrepared: boolean = await this.prepareSettings();
    if (!settingsPrepared) {
      const errorMsg = `USDⓈ-M Futures - Open position, leverage or hedge mode wasn't set`;
      this.logger.error(errorMsg);
      this.sendTgMessageError(errorMsg);
      return;
    }

    const exchangeInfo: FuturesExchangeInfo =
      await this.binanceService.getExchangeInfo();
    const lotSizeFilter: SymbolLotSizeFilter = this.getLotSizeFilter(
      exchangeInfo,
      this.symbol,
    );
    const decimals: number = this.getDecimals(
      lotSizeFilter.stepSize.toString(),
    );
    const balances: FuturesAccountBalance[] =
      await this.binanceService.getBalanceV3();
    const ticker_: SymbolPrice | SymbolPrice[] =
      await this.binanceService.getSymbolPriceTicker({
        symbol: this.symbol,
      });
    const usdcItem: FuturesAccountBalance = balances.find(
      (item: FuturesAccountBalance) => {
        return item.asset === this.quoteAsset;
      },
    );

    const amount: string =
      this.assetValueType === 'percent'
        ? new Big(usdcItem.availableBalance)
            .times(new Big(this.marginAssetValue).div(100))
            .toFixed(this.maxPrecision, Big.roundDown)
        : this.marginAssetValue;

    const leveragedUsdcBalance = new Big(amount).mul(this.leverage);
    const ticker: SymbolPrice = Array.isArray(ticker_) ? ticker_[0] : ticker_;
    const baseAssetAmount = leveragedUsdcBalance
      .div(ticker.price)
      .toFixed(decimals, Big.roundDown);

    if (new Big(baseAssetAmount).lte(0)) {
      const errorMsg = 'USDⓈ-M Futures - Amount less then required minimal';
      this.logger.error(errorMsg, {
        baseAssetAmount,
        usdcBalance: usdcItem.availableBalance,
        usdcBalanceLeveraged: leveragedUsdcBalance.toString(),
      });
      this.sendTgMessageError(errorMsg);
      return;
    }
    const positionSide = side === 'BUY' ? 'LONG' : 'SHORT';

    const order = await this.binanceService.submitNewOrder({
      symbol: this.symbol,
      side,
      positionSide,
      type: 'MARKET',
      quantity: +baseAssetAmount,
    });
    const filledOrder = await this.awaitFilledOrder(order.orderId);

    const executedQty = filledOrder.executedQty.toString();
    const avgPrice = filledOrder.avgPrice.toString();
    const cumQuote = filledOrder.cumQuote.toString();

    const doc = await this.macdDbService.create({
      orderType: OrderType.OpenPosition,
      status: MacdStatus.Finished,
      symbol: this.symbol,
      baseAsset: this.baseAsset,
      quoteAsset: this.quoteAsset,
      marginAsset: this.marginAsset,
      side,
      positionSide,
      orderId: filledOrder.orderId,
      updateTime: filledOrder.updateTime,
      executedQty,
      avgPrice,
      cumQuote,
    });
    this.logger.log('doc', doc);
    this.sendTgMsgSuccess({
      orderType: OrderType.OpenPosition,
      positionSide,
      symbol: this.symbol,
      orderId: filledOrder.orderId,
      timestamp: filledOrder.updateTime,
      executedQty,
      avgPrice,
      cumQuote,
    });
  }

  async closePositions(): Promise<boolean> {
    const settingsPrepared: boolean = await this.prepareSettings();
    if (!settingsPrepared) {
      const errorMsg = `USDⓈ-M Futures - Close positions, leverage or hedge mode wasn't set`;
      this.logger.error(errorMsg);
      this.sendTgMessageError(errorMsg);
      return false;
    }

    const positions: FuturesPositionV3[] =
      await this.binanceService.getPositionsV3(this.symbol);

    for (const item of positions) {
      const positionSide: 'BOTH' | 'LONG' | 'SHORT' = item.positionSide;
      const sideReverse: 'BUY' | 'SELL' =
        positionSide === 'LONG' ? 'SELL' : 'BUY';
      const amount: number = +new Big(item.positionAmt).abs().toString();

      const closePositionOrder = await this.binanceService.submitNewOrder({
        symbol: this.symbol,
        side: sideReverse,
        positionSide: positionSide,
        type: 'MARKET',
        quantity: amount,
      });

      const filledOrder = await this.awaitFilledOrder(
        closePositionOrder.orderId,
      );

      const executedQty = filledOrder.executedQty.toString();
      const avgPrice = filledOrder.avgPrice.toString();
      const cumQuote = filledOrder.cumQuote.toString();

      const doc = await this.macdDbService.create({
        orderType: OrderType.ClosePosition,
        status: MacdStatus.Finished,
        symbol: this.symbol,
        baseAsset: this.baseAsset,
        quoteAsset: this.quoteAsset,
        marginAsset: this.marginAsset,
        side: filledOrder.side,
        positionSide,
        orderId: filledOrder.orderId,
        updateTime: filledOrder.updateTime,
        executedQty,
        avgPrice,
        cumQuote,
      });
      this.logger.log('doc', doc);
      this.sendTgMsgSuccess({
        orderType: OrderType.ClosePosition,
        positionSide,
        symbol: this.symbol,
        orderId: filledOrder.orderId,
        timestamp: filledOrder.updateTime,
        executedQty,
        avgPrice,
        cumQuote,
      });
    }
    return true;
  }

  calcPositionSideToTrade(closePrices: number[]): 'SHORT' | 'LONG' {
    const ewm12: number[] = this.calc.calculateSMA(closePrices, 12);

    const ewm22: number[] = this.calc.calculateSMA(closePrices, 22);

    const macd: number[] = ewm12.map((value, index) => value - ewm22[index]);

    const latestMACD: number = macd[macd.length - 1];

    const side = latestMACD > 0 ? 'LONG' : 'SHORT';

    this.logger.log('USDⓈ-M Futures - Calculated items', { side, latestMACD });

    return side;
  }

  async prepareSettings(): Promise<boolean> {
    const resLeverage: SetLeverageResult =
      await this.binanceService.setLeverage(this.symbol, this.leverage);

    let dualSidePosition = (await this.binanceService.getCurrentPositionMode())
      .dualSidePosition;

    if (!dualSidePosition) {
      const res = await this.binanceService.setPositionMode('true');
      if (res.msg === 'success') {
        dualSidePosition = true;
      }
    }

    if (resLeverage.leverage !== this.leverage || !dualSidePosition) {
      return false;
    } else {
      return true;
    }
  }

  async awaitFilledOrder(orderId: number): Promise<OrderResult> {
    const deferred = new Deferred<OrderResult>();
    const maxWaitTime = 360000; // Max waiting time 6 minutes

    // Timeout for cancelling through maxWaitTime
    const timeout = setTimeout(() => {
      deferred.reject(
        new Error('USDⓈ-M Futures - Timeout waiting for order execution'),
      );
      clearInterval(interv);
    }, maxWaitTime);

    const interv = setInterval(() => {
      void (async () => {
        try {
          const resultOrder: OrderResult = await this.binanceService.getOrder({
            symbol: this.symbol,
            orderId,
          });
          if (resultOrder.status === 'FILLED') {
            clearInterval(interv);
            clearTimeout(timeout);
            deferred.resolve(resultOrder);
          }
          if (
            ['CANCELED', 'PENDING_CANCEL', 'REJECTED', 'EXPIRED'].includes(
              resultOrder.status,
            )
          ) {
            clearTimeout(timeout);
            clearInterval(interv);
            deferred.reject(resultOrder);
          }
        } catch (err) {
          clearTimeout(timeout);
          clearInterval(interv);
          deferred.reject(err);
        }
      })();
    }, 5000);

    return deferred.promise;
  }

  areOnlyOneSidePositions(positions: FuturesPositionV3[]): boolean {
    if (positions.length === 0) return true;
    const firstPosition: FuturesPositionV3 = positions[0];
    const firstSide: PositionSide = firstPosition.positionSide;
    for (const position of positions) {
      if (position.positionSide !== firstSide) return false;
    }
    return true;
  }

  sendTgMsgSuccess({
    orderType,
    positionSide,
    symbol,
    orderId,
    timestamp,
    executedQty,
    avgPrice,
    cumQuote,
  }: {
    orderType: OrderType;
    positionSide: 'LONG' | 'SHORT' | 'BOTH';
    symbol: string;
    orderId: number;
    timestamp: number;
    executedQty: string;
    avgPrice: string;
    cumQuote: string;
  }) {
    const sideEmoji = positionSide === 'LONG' ? '\u{1F4C8}' : '\u{1F4C9}';
    const timeFormatted = dayjs(timestamp).format('MMMM D, YYYY h:mm A');

    const text =
      `<b>${sideEmoji} USDⓈ-M Futures strategy "MACD" for ${symbol}</b> \n\n` +
      `${orderType === OrderType.OpenPosition ? 'Opening' : 'Closing'} ${positionSide} position\n` +
      `Average price: ${avgPrice} ${this.quoteAsset}\n` +
      `Executed quantity: ${executedQty} ${this.baseAsset}\n` +
      `Total trade value: ${cumQuote} ${this.quoteAsset}\n` +
      `Order id: ${orderId} \n` +
      `Time: ${timeFormatted} UTC`;
    this.tgService.sendMessage(text);
  }

  sendTgMessageError(errorMessage: string) {
    const text = `\u{2757} Error\n\n` + errorMessage;
    this.tgService.sendSystemMessage(text);
  }

  /** Used for getting precision(filter.stepSize) for base asset
   * @param exchangeInfo
   * @param symbol
   */
  getLotSizeFilter(
    exchangeInfo: FuturesExchangeInfo,
    symbol: string,
  ): SymbolLotSizeFilter {
    const symbol_: FuturesSymbolExchangeInfo = exchangeInfo.symbols.find(
      (item) => item.symbol === symbol,
    );
    const filter: SymbolLotSizeFilter = symbol_.filters.find(
      (item) => item.filterType === 'LOT_SIZE',
    );
    return filter;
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
}
