import { Injectable, Logger } from '@nestjs/common';
import { BinanceFeaturesCoinMService } from 'src/modules/binance/binance-features-coinm.service';
import { CoinMPbmStrategyDbService } from 'src/modules/db/coinm-pbm-strategy-db.service';
import { CommonCalcService } from 'src/modules/strategies/services/common-calc.service';
import { TelegramService } from 'src/modules/telegram/telegram.service';
import config from 'src/config';
import { Kline, SymbolPrice } from 'binance';
import Big from 'big.js';
import * as dayjs from 'dayjs';
import {
  PbmStatus,
  CoinMPbmStrategy,
} from '../../db/schemas/coinm-pbm-strategy.schema';
import { EnabledOnly } from '../../../common/decorators/enabled-only';
import {
  FuturesCoinMAccountBalance,
  NewOrderResult,
  OrderResult,
  SetLeverageResult,
} from 'binance/lib/types/futures';
import { Deferred } from 'ts-deferred';
import { PositionRisk } from 'binance/lib/types/coin';

@Injectable()
export class CoinMPbmStrategyService {
  private readonly logger = new Logger(CoinMPbmStrategyService.name);
  maxPrecision = 8;
  isEnabled = config.strategies.coinMPbm.isEnabled;
  paramVWMA = config.strategies.coinMPbm.paramVWMA;
  paramPMARP = config.strategies.coinMPbm.paramPMARP;
  paramSMA = config.strategies.coinMPbm.paramSMA;
  paramBWWP = config.strategies.coinMPbm.paramBWWP;
  exitDurationMinutes = config.strategies.coinMPbm.exitDurationMinutes;
  symbol = config.strategies.coinMPbm.symbol;
  baseAsset = config.strategies.coinMPbm.baseAsset;
  leverage = config.strategies.coinMPbm.leverage;
  contractSize = config.strategies.coinMPbm.contractSize;
  quoteAsset = config.strategies.coinMPbm.quoteAsset;
  positionSide = config.strategies.coinMPbm.positionSide;
  assetValueType = config.strategies.coinMPbm.assetValueType;
  marginAssetValue = config.strategies.coinMPbm.marginAssetValue;

  constructor(
    private binanceService: BinanceFeaturesCoinMService,
    private coinMPbmDbService: CoinMPbmStrategyDbService,
    private calc: CommonCalcService,
    private tgService: TelegramService,
  ) {}

  // @EnabledOnly()
  // async testRun() {
  //   await this.checkTasksForPhase1();
  //   await new Promise((resolve) => setTimeout(resolve, 5000));
  //   await this.checkTasksForPhase2();
  // }

  @EnabledOnly()
  async checkTasksForPhase1() {
    const areActiveTradingDeals = await this.coinMPbmDbService.exists({
      status: 'HOLDING',
    });

    if (!areActiveTradingDeals) {
      await this.binanceService.testConnectivity();

      const klines: Kline[] = await this.binanceService.getKlines({
        symbol: this.symbol,
        interval: '15m',
      });

      const { closePrices, volumes } =
        this.calc.volumesAndClosesFromKlines(klines);
      const doWeNeedToTradePhase1 = this.doWeNeedToTradePhase1(
        volumes,
        closePrices,
      );

      if (doWeNeedToTradePhase1) {
        await this.executeTradePhase1();
      }
    }
  }

  @EnabledOnly()
  async checkTasksForPhase2() {
    const areActiveTradingDeals = await this.coinMPbmDbService.exists({
      status: 'HOLDING',
    });

    if (areActiveTradingDeals) {
      await this.binanceService.testConnectivity();

      await this.handleActiveTradingDeals();
    }
  }

  async handleActiveTradingDeals() {
    const activeTradingDeals: CoinMPbmStrategy[] =
      await this.coinMPbmDbService.findAll({
        status: 'HOLDING',
      });

    if (activeTradingDeals.length > 1) {
      const errorMsg = `COIN-M Futures - more than one holding records in db`;
      this.logger.error(errorMsg);
      this.sendTgMsgError(errorMsg);
      return null;
    }

    const deal = activeTradingDeals[0];

    const isExitTime = dayjs(deal.phase1Timestamp)
      .add(this.exitDurationMinutes, 'minute')
      .isBefore(dayjs());

    if (isExitTime) {
      const positions: PositionRisk[] =
        await this.binanceService.getPositions();

      const openedPositions: PositionRisk[] =
        this.getOpenedPositions(positions);

      if (openedPositions.length === 0) {
        const errorMsg = `COIN-M Futures - db position doesn't exists on binance`;
        await this.coinMPbmDbService.update(
          deal._id as string,
          { status: PbmStatus.Error },
          { errorMessages: errorMsg },
        );
        this.logger.error(errorMsg);
        this.sendTgMsgError(errorMsg);
        return null;
      }

      if (openedPositions.length > 1) {
        const errorMsg = `COIN-M Futures - more than one opened positions on binance`;
        await this.coinMPbmDbService.update(
          deal._id as string,
          { status: PbmStatus.Error },
          { errorMessages: errorMsg },
        );
        this.logger.error(errorMsg);
        this.sendTgMsgError(errorMsg);
        return null;
      }
      await this.executeTradePhase2ClosePosition(deal, openedPositions[0]);
    }
  }

  async executeTradePhase1(): Promise<CoinMPbmStrategy | null> {
    const settingsPrepared: boolean = await this.prepareSettings();
    if (!settingsPrepared) {
      const errorMsg = `COIN-M Futures - Phase 1, Leverage or hedge mode wasn't set`;
      this.logger.error(errorMsg);
      this.sendTgMsgError(errorMsg);
      return null;
    }

    const balances: FuturesCoinMAccountBalance[] =
      await this.binanceService.getBalance();

    // BTC balance for BTCUSD_PERP
    const balanceBaseAsset: FuturesCoinMAccountBalance = balances.find(
      (item) => item.asset === this.baseAsset,
    );

    const symbolPriceTickers = await this.binanceService.getSymbolPriceTicker({
      symbol: this.symbol,
    });

    const ticker: SymbolPrice = Array.isArray(symbolPriceTickers)
      ? symbolPriceTickers[0]
      : symbolPriceTickers;

    const amount: string =
      this.assetValueType === 'percent'
        ? new Big(balanceBaseAsset.availableBalance)
            .times(new Big(this.marginAssetValue).div(100))
            .toFixed(this.maxPrecision, Big.roundDown)
        : this.marginAssetValue;

    const maxPositionUsd = new Big(amount)
      .times(ticker.price)
      .times(this.leverage);

    const availableContracts: Big = new Big(maxPositionUsd)
      .div(this.contractSize)
      .round(0, 0);

    if (availableContracts.lte(0)) {
      const errorText =
        `COIN-M Futures - Is not enough balance for ` +
        `buying contracts phase 1, symbol: ${this.symbol}`;
      this.logger.error(errorText);
      this.sendTgMsgError(errorText);
      return;
    }
    const side: 'BUY' | 'SELL' = this.positionSide === 'LONG' ? 'BUY' : 'SELL';

    this.logger.log('params', {
      symbol: this.symbol,
      side,
      positionSide: this.positionSide,
      type: 'MARKET',
      quantity: availableContracts.toNumber(),
    });

    const order: NewOrderResult = await this.binanceService.submitNewOrder({
      symbol: this.symbol,
      side,
      positionSide: this.positionSide,
      type: 'MARKET',
      quantity: availableContracts.toNumber(),
    });

    const filledOrder: OrderResult = await this.awaitFilledOrder(order.orderId);

    // @ts-ignore
    const cumBase = filledOrder?.cumBase?.toString() as string; // eslint-disable-line

    const doc = await this.coinMPbmDbService.create({
      symbol: this.symbol,
      baseAsset: this.baseAsset,
      quoteAsset: this.quoteAsset,
      status: PbmStatus.Holding,
      phase1Type: filledOrder.type,
      phase1OrderId: filledOrder.orderId,
      phase1Side: filledOrder.side,
      phase1Timestamp: filledOrder.updateTime,
      phase1OrigQty: filledOrder.origQty.toString(),
      phase1CumBase: cumBase,
    });
    this.logger.log('COIN-M Futures - doc', doc);
    this.sendTgMsgSuccessPhase1({
      side: filledOrder.side,
      symbol: this.symbol,
      orderId: filledOrder.orderId,
      timestamp: filledOrder.updateTime,
      origQty: filledOrder.origQty.toString(),
      cumBase: cumBase,
    });
    return doc;
  }

  async executeTradePhase2ClosePosition(
    deal: CoinMPbmStrategy,
    position: PositionRisk,
  ): Promise<boolean> {
    const settingsPrepared: boolean = await this.prepareSettings();
    if (!settingsPrepared) {
      const errorMsg = `COIN-M Futures - Phase 2, Leverage or hedge mode wasn't set`;
      this.logger.error(errorMsg);
      this.sendTgMsgError(errorMsg);
      return false;
    }

    const amountAbs = new Big(position.positionAmt).abs();
    if (
      position.symbol === this.symbol &&
      ['LONG', 'SHORT'].includes(position.positionSide) &&
      amountAbs.gt(0)
    ) {
      const sideReverse: 'BUY' | 'SELL' =
        position.positionSide === 'LONG' ? 'SELL' : 'BUY';

      const closePositionOrder = await this.binanceService.submitNewOrder({
        symbol: this.symbol,
        side: sideReverse,
        positionSide: position.positionSide,
        type: 'MARKET',
        quantity: amountAbs.toNumber(),
      });

      const filledOrder: OrderResult = await this.awaitFilledOrder(
        closePositionOrder.orderId,
      );

      // @ts-ignore
      const cumBase = filledOrder?.cumBase?.toString() as string; // eslint-disable-line

      const doc = await this.coinMPbmDbService.update(deal._id as string, {
        status: PbmStatus.Finished,
        phase2Type: filledOrder.type,
        phase2OrderId: filledOrder.orderId,
        phase2Side: filledOrder.side,
        phase2Timestamp: filledOrder.updateTime,
        phase2OrigQty: filledOrder.origQty.toString(),
        phase2CumBase: cumBase,
      });
      this.logger.log('COIN-M Futures - doc', doc);
      this.sendTgMsgSuccessPhase2({
        side: filledOrder.side,
        symbol: this.symbol,
        orderId: filledOrder.orderId,
        timestamp: filledOrder.updateTime,
        origQty: filledOrder.origQty.toString(),
        cumBase: cumBase,
      });
      return true;
    }
    return false;
  }

  getOpenedPositions(positions_: PositionRisk[]): PositionRisk[] {
    const positions: PositionRisk[] = [];

    for (const position of positions_) {
      const amountAbs = new Big(position.positionAmt).abs();
      if (
        position.symbol === this.symbol &&
        ['LONG', 'SHORT'].includes(position.positionSide) &&
        amountAbs.gt(0)
      ) {
        positions.push(position);
      }
    }
    return positions;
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

  doWeNeedToTradePhase1(volumes: number[], closePrices: number[]): boolean {
    const pmarp: number = this.calc.calculate_PMARP(
      closePrices,
      volumes,
      this.paramVWMA,
      this.paramPMARP,
    );

    const bbwp: number = this.calc.calculate_BBWP(
      closePrices,
      this.paramSMA,
      this.paramBWWP,
    );

    const ewm21: number[] = this.calc.ewmAdjustTrue(closePrices, 21);

    const ewm55: number[] = this.calc.ewmAdjustTrue(closePrices, 55);

    const macd: number[] = ewm21.map((value, index) => value - ewm55[index]);

    const latestMACD: number = macd[macd.length - 1];

    this.logger.log('COIN-M Futures - Calculated items phase 1', {
      bbwp,
      pmarp,
      latestMACD,
    });

    return bbwp < 35 && pmarp < 15 && latestMACD > 0;
  }

  doWeNeedToTradePhase2(volumes: number[], closePrices: number[]): boolean {
    const pmarp: number = this.calc.calculate_PMARP(
      closePrices,
      volumes,
      this.paramVWMA,
      this.paramPMARP,
    );

    this.logger.log('COIN-M Futures - Calculated items phase 2', { pmarp });

    return pmarp < 15;
  }

  async awaitFilledOrder(orderId: number): Promise<OrderResult> {
    const deferred = new Deferred<OrderResult>();
    const maxWaitTime = 360000; // Max waiting time 6 minutes

    // Timeout for cancelling through maxWaitTime
    const timeout = setTimeout(() => {
      deferred.reject(new Error('Timeout waiting for order execution'));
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

  sendTgMsgSuccessPhase1({
    side,
    symbol,
    orderId,
    timestamp,
    origQty,
    cumBase,
  }: {
    side: 'SELL' | 'BUY';
    symbol: string;
    orderId: number;
    timestamp: number;
    origQty: string;
    cumBase: string;
  }) {
    const positionSide: 'LONG' | 'SHORT' = side === 'SELL' ? 'SHORT' : 'LONG';

    const sideEmoji = positionSide === 'LONG' ? '\u{1F4C8}' : '\u{1F4C9}';
    const timeFormatted = dayjs(timestamp).format('MMMM D, YYYY h:mm A');
    const sideFormatted =
      positionSide.toLocaleLowerCase().charAt(0).toUpperCase() +
      positionSide.toLocaleLowerCase().slice(1);

    const text =
      `<b>${sideEmoji} COIN-M Futures strategy "BBWP+PMARP+MACD" for ${symbol}</b>\n\n` +
      `Phase 1 - ${sideFormatted} and holding\n` +
      `Total with fee: ${cumBase} ${this.baseAsset}\n` +
      `Contracts quantity: ${origQty}\n` +
      `Contract price: ${this.contractSize} ${this.quoteAsset}\n` +
      `Order id: ${orderId} \n` +
      `Time: ${timeFormatted} UTC`;
    this.tgService.sendMessage(text);
  }

  sendTgMsgSuccessPhase2({
    side,
    symbol,
    orderId,
    timestamp,
    origQty,
    cumBase,
  }: {
    side: 'SELL' | 'BUY';
    symbol: string;
    orderId: number;
    timestamp: number;
    origQty: string;
    cumBase: string;
  }) {
    const sideEmoji = side === 'BUY' ? '\u{1F4C9}' : '\u{1F4C8}';
    const timeFormatted = dayjs(timestamp).format('MMMM D, YYYY h:mm A');

    const text =
      `<b>${sideEmoji} COIN-M Futures strategy "BBWP+PMARP+MACD" for ${symbol}</b>\n\n` +
      `Phase 2 - Close position \n` +
      `Total with fee: ${cumBase} ${this.baseAsset}\n` +
      `Contracts quantity: ${origQty}\n` +
      `Contract price: ${this.contractSize} ${this.quoteAsset}\n` +
      `Order id: ${orderId} \n` +
      `Time: ${timeFormatted} UTC`;
    this.tgService.sendMessage(text);
  }

  sendTgMsgError(errorMessage: string) {
    const text = `\u{2757} Error\n\n` + errorMessage;
    this.tgService.sendSystemMessage(text);
  }
}
