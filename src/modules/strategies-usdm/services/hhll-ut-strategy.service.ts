/* prettier-ignore-file */
import { Injectable, Logger } from '@nestjs/common';
import { BinanceUsdmService } from 'src/modules/binance/binance-usdm.service';
import { Kline } from 'binance';
import * as dayjs from 'dayjs';
import { KlineInterval, SymbolLotSizeFilter } from 'binance/lib/types/shared';
import {
  FuturesAccountBalance,
  FuturesExchangeInfo,
  FuturesSymbolExchangeInfo,
  SetLeverageResult,
} from 'binance/lib/types/futures';
import Big from 'big.js';
import { HhllUtStrategyDbService } from 'src/modules/strategies-usdm/db/services/hhll-ut-strategy-db.service';
import { BinanceApiService } from 'src/modules/binance/binance-api.service';
import { TelegramService } from 'src/modules/telegram/telegram.service';
import {
  WebsocketClient,
  WsMessageFuturesUserDataTradeUpdateEventFormatted as WsTradeUpdateEvent,
  WsMessageKlineFormatted,
} from 'binance';
import { randomString } from 'src/helpers/random';
import { CandleCacheService } from 'src/modules/strategies-usdm/services/candle-cache.service';
import { HhllUtStatus, WsOrder } from 'src/modules/strategies-usdm/types';
import { CalcHhll } from 'src/modules/strategies-usdm/services/helpers/hhll-calc';
import { CalcUt } from 'src/modules/strategies-usdm/services/helpers/ut-calc';
import { Common } from 'src/modules/strategies-usdm/services/helpers/common';
import { HhllUtTgService } from 'src/modules/strategies-usdm/services/helpers/hhll-ut-tg';
import { HhllUtStrategy } from 'src/modules/strategies-usdm/db/schemas/hhll-ut-strategy.schema';
import {
  CommissionTrade,
  AggregatedTrade,
  OrderInfo,
  PnlResult,
} from 'src/modules/strategies-usdm/types';
import { FuturesPositionTrade } from 'binance/lib/types/futures';

@Injectable()
export class HhllUtStrategyService {
  private readonly logger = new Logger(HhllUtStrategyService.name);
  // --- Candle cache ---
  private cacheKey: string;
  private wsClient?: WebsocketClient;
  private readonly activeStatuses = [
    HhllUtStatus.Started,
    HhllUtStatus.Phase1OrderPlaced,
    HhllUtStatus.Phase1OrderFullFilled,
    HhllUtStatus.Phase2TpSlOrdersPlaced,
    HhllUtStatus.Phase2TpOrderFilled,
    HhllUtStatus.Phase2SlOrderFilled,
    HhllUtStatus.Phase2ErrorTpSlOrdersFilledPartially,
  ];

  private readonly symbol: string = 'BTCUSDT';
  private readonly baseAsset: string = 'BTC';
  private readonly quoteAsset: string = 'USDT';
  private readonly interval: KlineInterval = '15m';
  private readonly leverage: number = 10;

  private readonly defaultLeftBars = 4;
  private readonly defaultRightBars = 4;

  private lastProcessTs = 0;
  private isProcessing = false;

  constructor(
    private readonly binanceService: BinanceUsdmService,
    private readonly hhllDbService: HhllUtStrategyDbService,
    private readonly binanceApiService: BinanceApiService,
    private readonly candleCache: CandleCacheService,
    private readonly tgService: TelegramService,
  ) {
    this.cacheKey = `${this.symbol}_${this.interval}`;
  }

  async onApplicationBootstrap() {
    // Всегда подключаем WS для отслеживания закрытия TP/SL
    await this.wsInitKlinesCashing();
    await this.wsInitUserDataStream();
    console.log('HHLL: onApplicationBootstrap');
    // setTimeout(async () => {
    // await this.testOpenPosition('BUY');
    // }, 5000);
  }

  async processCache() {
    const hasActive = await this.hhllDbService.exists({
      status: { $in: this.activeStatuses },
    });
    if (hasActive) {
      this.logger.log('HHLL: active position found, skip processing');
      return;
    }
    this.logger.log('Processing cache');

    const candles = this.candleCache.get(this.cacheKey);
    const hhll = CalcHhll.calcHhLl(
      candles,
      this.defaultLeftBars,
      this.defaultRightBars,
    );
    const alerts = CalcUt.calcUtBotAlerts(candles);
    const lastIndex = candles.length - 1;
    const newAlerts = alerts.filter((alert) => alert.index === lastIndex);
    // this.logger.debug('HHLL summary', hhll.uniqueSets);
    if (newAlerts.length > 0) {
      // this.logger.log(`New UT Bot Alerts generated on last candle: ${newAlerts.length}`);
      // this.logger.debug('New UT Alerts', newAlerts);
      const pivotHighs = hhll.uniqueSets.HH;
      const pivotLows = hhll.uniqueSets.LL;
      const lastHigh = pivotHighs[pivotHighs.length - 1]?.price;
      const lastLow = pivotLows[pivotLows.length - 1]?.price;
      const lookbackBars = 20;
      for (const alert of newAlerts) {
        if (
          alert.signal === 'BUY' &&
          lastHigh !== undefined &&
          alert.price > lastHigh
        ) {
          const startIdx = Math.max(0, alert.index - lookbackBars);
          const recentPivotLows = pivotLows.filter(
            (p) => p.index >= startIdx && p.index < alert.index,
          );
          const slFromLL =
            recentPivotLows.length > 0
              ? Math.min(...recentPivotLows.map((p) => p.price))
              : lastLow;
          if (slFromLL === undefined) continue;
          const distance = Math.abs(alert.price - slFromLL);
          const slPrice = slFromLL;
          const tpPrice = alert.price + distance;
          this.logger.log(
            `BUY signal at ${alert.price}, SL from LL=${slPrice}, TP=${tpPrice}`,
          );
          const sizing = await this.computePositionSize();
          if ('reason' in sizing) {
            this.logger.warn(`Sizing failed: ${sizing.reason}`);
          } else {
            void HhllUtTgService.sendTgMsgTemp({
              tgService: this.tgService,
              positionSide: 'LONG',
              symbol: this.symbol,
              entryPrice: alert.price.toString(),
              quoteAsset: this.quoteAsset,
              tpPrice: tpPrice.toString(),
              slPrice: slPrice.toString(),
            });

            // await this.phase1OpenPosition(
            //   'BUY',
            //   slPrice,
            //   tpPrice,
            //   sizing.quantity,
            // );
          }
        } else if (
          alert.signal === 'SELL' &&
          lastLow !== undefined &&
          alert.price < lastLow
        ) {
          const startIdx = Math.max(0, alert.index - lookbackBars);
          const recentPivotHighs = pivotHighs.filter(
            (p) => p.index >= startIdx && p.index < alert.index,
          );
          const slFromHH =
            recentPivotHighs.length > 0
              ? Math.max(...recentPivotHighs.map((p) => p.price))
              : lastHigh;
          if (slFromHH === undefined) continue;
          const distance = Math.abs(slFromHH - alert.price);
          const slPrice = slFromHH;
          const tpPrice = alert.price - distance;
          this.logger.log(
            `SELL signal at ${alert.price}, SL from HH=${slPrice}, TP=${tpPrice}`,
          );
          const sizing = await this.computePositionSize();
          if ('reason' in sizing) {
            this.logger.warn(`Sizing failed: ${sizing.reason}`);
          } else {
            void HhllUtTgService.sendTgMsgTemp({
              tgService: this.tgService,
              positionSide: 'SHORT',
              symbol: this.symbol,
              entryPrice: alert.price.toString(),
              quoteAsset: this.quoteAsset,
              tpPrice: tpPrice.toString(),
              slPrice: slPrice.toString(),
            });
            // await this.phase1OpenPosition(
            //   'SELL',
            //   slPrice,
            //   tpPrice,
            //   sizing.quantity,
            // );
          }
        }
      }
    }
  }

  // Phase 1: opening position
  async phase1OpenPosition(
    side: 'BUY' | 'SELL',
    slPrice: number,
    tpPrice: number,
    quantity: number,
  ) {
    try {
      this.logger.log('START_TIME', dayjs().format());

      const settingsPrepared: boolean = await this.prepareSettings();
      if (!settingsPrepared) {
        this.errorMsg(
          `USDⓈ-M Futures - Phase 1, Leverage or hedge mode wasn't set`,
        );
        return null;
      }

      const clientOrderId = randomString(20);
      const positionSide = side === 'BUY' ? 'LONG' : 'SHORT';
      const type = 'MARKET';

      const doc = await this.hhllDbService.create({
        symbol: this.symbol,
        baseAsset: this.baseAsset,
        quoteAsset: this.quoteAsset,
        slPriceCalculated: String(slPrice),
        tpPriceCalculated: String(tpPrice),
        status: HhllUtStatus.Started,
        phase1Type: type,
        phase1ClientOrderId: clientOrderId,
        phase1Side: side,
        phase1PositionSide: positionSide,
        phase1OrigQty: String(quantity),
      });

      const positionOrder = await this.binanceService.submitNewOrder({
        symbol: this.symbol,
        side,
        positionSide,
        type,
        quantity,
        newClientOrderId: clientOrderId,
      });

      await this.hhllDbService.update(doc._id as string, {
        phase1OrderId: positionOrder.orderId,
        phase1Timestamp: positionOrder.updateTime,
        status: HhllUtStatus.Phase1OrderPlaced,
      });

      this.logger.log('Phase 1 doc', doc);
    } catch (err) {
      this.logger.error(err);
      this.errorMsg('USDⓈ-M Futures - Error while trying to open orders');
    }
  }

  async phase2OpenTpSlOrders() {
    let model: HhllUtStrategy | null = null;

    try {
      const models = await this.hhllDbService.findAll({
        symbol: this.symbol,
        status: HhllUtStatus.Phase1OrderFullFilled,
      });
      if (models.length === 0) return;
      if (models.length > 1) {
        this.errorMsg(
          'HHLL: more than 1 full filled limit orders placed in database',
        );
        return;
      }
      model = models[0];
      const isLong = model.phase1Side === 'BUY';
      const stopPrice = model.slPriceCalculated;
      const takePrice = model.tpPriceCalculated;

      const positionSide = isLong ? 'LONG' : 'SHORT';
      const oppositeSide = isLong ? 'SELL' : 'BUY';
      const stopOrderPromise = this.binanceService.submitNewOrder({
        symbol: this.symbol,
        side: oppositeSide,
        positionSide,
        type: 'STOP_MARKET',
        quantity: +model.phase1ExecutedQty,
        stopPrice: Number(stopPrice),
        workingType: 'MARK_PRICE',
      });
      const takeProfitOrderPromise = this.binanceService.submitNewOrder({
        symbol: this.symbol,
        side: oppositeSide,
        positionSide,
        type: 'TAKE_PROFIT',
        quantity: +model.phase1ExecutedQty,
        price: Number(takePrice),
        stopPrice: Number(takePrice),
        workingType: 'MARK_PRICE',
      });

      const [stopOrder, takeProfitOrder] = await Promise.all([
        stopOrderPromise,
        takeProfitOrderPromise,
      ]);

      if (
        ['NEW', 'PARTIALLY_FILLED', 'FILLED'].includes(stopOrder.status) &&
        ['NEW', 'PARTIALLY_FILLED', 'FILLED'].includes(takeProfitOrder.status)
      ) {
        await this.hhllDbService.update(model._id as string, {
          status: HhllUtStatus.Phase2TpSlOrdersPlaced,
          tpOrderId: takeProfitOrder.orderId,
          tpType: takeProfitOrder.origType,
          tpSide: takeProfitOrder.side,
          tpPositionSide: takeProfitOrder.positionSide as 'LONG' | 'SHORT',
          tpTimestamp: takeProfitOrder.updateTime,
          tpOrigQty: takeProfitOrder.origQty as string,
          slOrderId: stopOrder.orderId,
          slType: stopOrder.origType,
          slSide: stopOrder.side,
          slPositionSide: stopOrder.positionSide as 'LONG' | 'SHORT',
          slTimestamp: stopOrder.updateTime,
          slOrigQty: stopOrder.origQty as string,
        });

        const quoteQtyAmount = new Big(model.phase1AvgPrice).times(
          model.phase1ExecutedQty,
        );
        void HhllUtTgService.sendTgMsgPositionOpened({
          tgService: this.tgService,
          positionSide: model.phase1PositionSide,
          symbol: this.symbol,
          orderId: model.phase1OrderId,
          baseQtyAmount: model.phase1ExecutedQty,
          quoteQtyAmount: quoteQtyAmount.toFixed(2, 0),
          entryPrice: model.phase1AvgPrice.toString(),
          tpPrice: takePrice.toString(),
          slPrice: stopPrice.toString(),
          baseAsset: this.baseAsset,
          quoteAsset: this.quoteAsset,
          leverage: this.leverage,
        });

        this.logger.log('END_TIME', dayjs().format());
      } else {
        this.errorMsg('HHLL: TP/SL orders partially filled');
      }
    } catch (err) {
      this.logger.error(err);
      // eslint-disable-next-line @typescript-eslint/no-unsafe-member-access
      if (err?.code === -2010) {
        this.errorMsg('HHLL: Order would immediately trigger.');
      }
      this.errorMsg('HHLL: Error while trying to open TP/SL orders');

      setTimeout(() => {
        void this.cancelAllOrdersAndOpenedPositions();
      }, 5000);

      const errMsg = err?.message as string;
      if (model && errMsg) {
        await this.hhllDbService.update(
          model._id as string,
          { status: HhllUtStatus.Error },
          { errorMessages: errMsg },
        );
      }
    }
  }

  async phase2TpOrderFilled({
    model,
    tpOrderId,
    tpAveragePrice,
  }: {
    model: HhllUtStrategy;
    tpOrderId: number;
    tpAveragePrice: number;
  }) {
    await this.hhllDbService.update(model._id as string, {
      status: HhllUtStatus.Phase2TpOrderFilled,
      tpAvgPrice: tpAveragePrice,
    });

    const phase1OrderInfo: OrderInfo = await this.getTradeInfo(
      model.phase1OrderId,
    );

    const tpOrderInfo: OrderInfo = await this.getTradeInfo(tpOrderId);

    await this.hhllDbService.update(model._id as string, {
      phase1OrderInfo,
      tpOrderInfo,
    });

    const pnl: PnlResult = Common.calcPnlForOrders({
      phase1Order: phase1OrderInfo,
      phase2TpOrder: tpOrderInfo,
      positionSide: model.phase1PositionSide,
    });

    const exitBaseQtyAmount = model.tpOrigQty;
    const exitQuoteQtyAmount = new Big(exitBaseQtyAmount).times(tpAveragePrice);

    void HhllUtTgService.sendTgMsgTpSlOrderPerformed({
      tgService: this.tgService,
      positionSide: model.phase1PositionSide,
      symbol: this.symbol,
      orderId: model.phase1OrderId,
      exitBaseQtyAmount,
      exitQuoteQtyAmount: exitQuoteQtyAmount.toFixed(2, 0),
      tpOrderId,
      exitPrice: tpAveragePrice.toString(),
      baseAsset: this.baseAsset,
      quoteAsset: this.quoteAsset,
      netPnl: pnl.netPnl,
    });

    setTimeout(() => {
      this.cancelAllOrdersAndOpenedPositions();
    }, 5000);
  }

  async phase2SlOrderFilled({
    model,
    slOrderId,
    slAveragePrice,
  }: {
    model: HhllUtStrategy;
    slOrderId: number;
    slAveragePrice: number;
  }) {
    await this.hhllDbService.update(model._id as string, {
      status: HhllUtStatus.Phase2SlOrderFilled,
      slAvgPrice: slAveragePrice,
    });

    const phase1OrderInfo: OrderInfo = await this.getTradeInfo(
      model.phase1OrderId,
    );

    const slOrderInfo: OrderInfo = await this.getTradeInfo(slOrderId);

    await this.hhllDbService.update(model._id as string, {
      phase1OrderInfo,
      slOrderInfo,
    });

    const pnl: PnlResult = Common.calcPnlForOrders({
      phase1Order: phase1OrderInfo,
      phase2SlOrder: slOrderInfo,
      positionSide: model.phase1PositionSide,
    });

    const exitBaseQtyAmount = model.slOrigQty;
    const exitQuoteQtyAmount = new Big(exitBaseQtyAmount).times(slAveragePrice);
    // TODO: Add telegram message

    void HhllUtTgService.sendTgMsgTpSlOrderPerformed({
      tgService: this.tgService,
      positionSide: model.phase1PositionSide,
      symbol: this.symbol,
      orderId: model.phase1OrderId,
      exitBaseQtyAmount,
      exitQuoteQtyAmount: exitQuoteQtyAmount.toFixed(2, 0),
      slOrderId,
      exitPrice: slAveragePrice.toString(),
      baseAsset: this.baseAsset,
      quoteAsset: this.quoteAsset,
      netPnl: pnl.netPnl,
    });

    setTimeout(() => {
      this.cancelAllOrdersAndOpenedPositions();
    }, 5000);
  }

  async phase2TpSlOrdersPartiallyFilled({
    tpOrderId,
    slOrderId,
  }: {
    tpOrderId?: number;
    slOrderId?: number;
  }) {
    const models = await this.hhllDbService.findAll({
      status: HhllUtStatus.Phase2TpSlOrdersPlaced,
      $or: [{ tpOrderId }, { slOrderId }],
    });
    if (models.length === 0) return;
    if (models.length > 1) {
      this.errorMsg(
        `HHLL: more than 1 tp/sl partially orders placed in database tpOrderId: ${tpOrderId}, slOrderId: ${slOrderId}`,
      );
      return;
    }
    const model = models[0];
    try {
      const slOrder_ = await this.binanceService.getOrder({
        symbol: this.symbol,
        orderId: +model.slOrderId,
      });
      const tpOrder_ = await this.binanceService.getOrder({
        symbol: this.symbol,
        orderId: +model.tpOrderId,
      });
      const totalExecuted = new Big(slOrder_.executedQty).plus(
        tpOrder_.executedQty,
      );
      if (totalExecuted.eq(model.phase1ExecutedQty)) {
        await this.hhllDbService.update(model._id as string, {
          status: HhllUtStatus.Phase2ErrorTpSlOrdersFilledPartially,
        });

        void HhllUtTgService.sendTgMsgTpSlPartiallyFilled({
          tgService: this.tgService,
          symbol: this.symbol,
          baseAsset: this.baseAsset,
          orderId: model.phase1OrderId,
          tpOrderId: model.tpOrderId,
          tpExecutedQty: tpOrder_.executedQty.toString(),
          slOrderId: model.slOrderId,
          slExecutedQty: slOrder_.executedQty.toString(),
        });
      }
    } catch (e) {
      this.errorMsg(
        `HHLL - Phase 2, error handling partially filled tp/sl orders`,
      );
      this.logger.error(e);
    }
  }

  async computePositionSize(): Promise<
    { success: true; quantity: number } | { success: false; reason: string }
  > {
    try {
      const exchangeInfo: FuturesExchangeInfo =
        await this.binanceService.getExchangeInfo();
      const lotSizeFilter: SymbolLotSizeFilter = Common.getLotSizeFilter(
        exchangeInfo,
        this.symbol,
      );
      // Helper: extract filters similar to cross-bb strategy
      const symbolInfo: FuturesSymbolExchangeInfo | undefined =
        exchangeInfo.symbols.find((s) => s.symbol === this.symbol);
      const minNotional = Number(
        (symbolInfo?.filters as any[] | undefined)?.find(
          (f) => f.filterType === 'MIN_NOTIONAL',
        )?.notional ?? 0,
      );
      const decimals: number = Common.getDecimals(
        lotSizeFilter.stepSize.toString(),
      );

      const ticker_ = await this.binanceService.getSymbolPriceTicker({
        symbol: this.symbol,
      });
      const tickerArr = Array.isArray(ticker_) ? ticker_ : [ticker_];
      const ticker = {
        price: String((tickerArr[0] as { price: string }).price),
      };

      // Balance
      const balances: FuturesAccountBalance[] =
        await this.binanceService.getBalanceV3();
      const quoteAsset = 'USDT';
      const quoteAssetBalance: FuturesAccountBalance | undefined =
        balances.find((item) => item.asset === quoteAsset);
      this.logger.log('quoteAssetBalance', quoteAssetBalance);
      if (!quoteAssetBalance) {
        return { success: false, reason: `No ${quoteAsset} futures balance` };
      }

      // 5% of available balance, then apply leverage
      const fivePercent = new Big(quoteAssetBalance.availableBalance).times(
        0.05,
      );
      this.logger.log('fivePercent', fivePercent.toFixed(10));
      const leveragedQuote = fivePercent.mul(this.leverage);

      // Convert quote to base quantity by price and round down to lot step
      const qtyBaseStr = leveragedQuote
        .div(ticker.price)
        .toFixed(decimals, Big.roundDown);
      this.logger.log('leveragedQuote', leveragedQuote.toFixed(10));
      this.logger.log('decimals', decimals);
      this.logger.log('qtyBaseStr', qtyBaseStr);
      const qtyBase = Number(qtyBaseStr);
      if (!isFinite(qtyBase) || qtyBase <= 0) {
        return {
          success: false,
          reason: 'Calculated quantity is non-positive',
        };
      }

      // Ensure min qty and min notional if needed (best-effort: derive from filter)
      const minQty = Number(lotSizeFilter.minQty);
      if (qtyBase < minQty) {
        return {
          success: false,
          reason: `Quantity ${qtyBase} < minQty ${minQty}`,
        };
      }
      // Check min notional
      if (leveragedQuote.lt(minNotional)) {
        return {
          success: false,
          reason: `Notional ${leveragedQuote.toString()} < MIN_NOTIONAL ${minNotional}`,
        };
      }

      // Return ok
      return { success: true, quantity: qtyBase };
    } catch (e) {
      this.logger.error(e);
      return { success: false, reason: 'Sizing error' };
    }
  }

  async cancelAllOrdersAndOpenedPositions() {
    try {
      await this.binanceService.cancelAllOpenOrders({
        symbol: this.symbol,
      });

      const positions = await this.binanceService.getPositionsV3(this.symbol);

      for (const position of positions) {
        const amountAbs = new Big(position.positionAmt).abs();
        const sideReverse: 'BUY' | 'SELL' =
          position.positionSide === 'LONG' ? 'SELL' : 'BUY';

        await this.binanceService.submitNewOrder({
          symbol: this.symbol,
          side: sideReverse,
          positionSide: position.positionSide,
          type: 'MARKET',
          quantity: amountAbs.toNumber(),
        });
        // TODO there can be cases that limit order performed partially, and we have money loss
        // We need to handle this case and save and notify about money loss
      }
    } catch (e) {
      this.logger.error(e);
      this.errorMsg(
        `USDⓈ-M Futures - Error closing all orders and opened positions`,
      );
    }
  }

  // ====== WS Handling ======
  wsInitClient() {
    if (this.wsClient) return;
    this.wsClient = this.binanceApiService.getWsClient();
    this.wsClient.on(
      'formattedMessage',
      (data: WsTradeUpdateEvent | WsMessageKlineFormatted) => {
        void this.wsHandleMessage(data);
      },
    );
  }

  async wsInitUserDataStream() {
    this.wsInitClient();
    await this.wsClient.subscribeUsdFuturesUserDataStream();
  }

  async wsInitKlinesCashing() {
    const klines: Kline[] = await this.binanceService.getKlines({
      symbol: this.symbol,
      interval: this.interval,
    });
    const candles = Common.buildCandles(klines);
    this.candleCache.init(this.cacheKey, this.interval, candles);
    this.wsInitClient();
    await this.wsClient.subscribeKlines(this.symbol, this.interval, 'usdm');
  }

  async wsHandleMessage(data: WsTradeUpdateEvent | WsMessageKlineFormatted) {
    if (data.eventType === 'kline') {
      await this.wsHandleMessageKline(data);
    }

    if (data?.eventType === 'ORDER_TRADE_UPDATE' && data.wsMarket === 'usdm') {
      await this.wsHandleMessageTradeUpdate(data);
    }
  }

  async wsHandleMessageKline(kMsg: WsMessageKlineFormatted) {
    const candle = Common.toCandle(kMsg.kline as any);
    // eslint-disable-next-line @typescript-eslint/no-unsafe-member-access
    if ((kMsg.kline as any).final)
      this.candleCache.pushClosed(this.cacheKey, candle);
    else this.candleCache.updatePartial(this.cacheKey, candle);
    const now = Date.now();
    if (now - this.lastProcessTs >= 1000 && !this.isProcessing) {
      this.isProcessing = true;
      this.lastProcessTs = now;
      try {
        await this.processCache();
      } catch (err) {
        this.logger.error(err);
      } finally {
        this.isProcessing = false;
      }
    }
  }

  async wsHandleMessageTradeUpdate(tu: WsTradeUpdateEvent) {
    const order = (tu as any).order as WsOrder;

    if (!order) return;

    const model = await this.hhllDbService.findOne({
      $or: [
        { phase1OrderId: order.orderId },
        { phase1ClientOrderId: order.clientOrderId },
        { tpOrderId: order.orderId },
        { slOrderId: order.orderId },
      ],
    });

    if (model) {
      if (
        model.phase1OrderId === order.orderId ||
        model.phase1ClientOrderId === order.clientOrderId
      ) {
        await this.wsHandleTpPositionOrder(order, model);
      }
      if (model.tpOrderId === order.orderId) {
        await this.wsHandleTuTpOrder(order, model);
      }
      if (model.slOrderId === order.orderId) {
        await this.wsHandleTuSlOrder(order, model);
      }
    }
  }

  async wsHandleTpPositionOrder(order: WsOrder, model: HhllUtStrategy) {
    if (!order) return;
    const orderId = order.orderId;

    if (order.orderStatus === 'FILLED') {
      const isPhase1Active = [
        HhllUtStatus.Started,
        HhllUtStatus.Phase1OrderPlaced,
      ].includes(model.status);

      this.logger.log('HHLL: order', order);

      if (model && isPhase1Active) {
        await this.hhllDbService.update(model._id as string, {
          phase1OrderId: order.orderId,
          status: HhllUtStatus.Phase1OrderFullFilled,
          phase1AvgPrice: order.averagePrice,
          phase1ExecutedQty: order.orderFilledAccumulatedQuantity?.toString(),
        });
        this.logger.log(`HHLL: Position opened, id=${orderId}`);
        // TODO: Add telegram message
        await this.phase2OpenTpSlOrders();
        return;
      }
    }
  }

  async wsHandleTuTpOrder(order: WsOrder, model: HhllUtStrategy) {
    const models = await this.hhllDbService.findAll({
      status: HhllUtStatus.Phase2TpSlOrdersPlaced,
      tpOrderId: order.orderId,
    });
    if (models.length === 0) return;
    if (models.length > 1) {
      this.errorMsg(
        `HHLL: more than 1 tp orders placed in database tpOrderId: ${order.orderId}`,
      );
      return;
    }
    model = models[0];
    const tpOrderId = order.orderId;
    const tpAveragePrice = order.averagePrice;
    const tpOrderStatus = order.orderStatus;

    if (tpOrderStatus === 'FILLED') {
      await this.phase2TpOrderFilled({
        model,
        tpOrderId,
        tpAveragePrice,
      });
    }
    if (tpOrderStatus === 'PARTIALLY_FILLED') {
      await this.phase2TpSlOrdersPartiallyFilled({
        tpOrderId,
      });
    }
  }

  async wsHandleTuSlOrder(order: WsOrder, model: HhllUtStrategy) {
    const models = await this.hhllDbService.findAll({
      status: HhllUtStatus.Phase2TpSlOrdersPlaced,
      slOrderId: order.orderId,
    });
    if (models.length === 0) return;
    if (models.length > 1) {
      this.errorMsg(
        `HHLL: more than 1 sl orders placed in database slOrderId: ${order.orderId}`,
      );
      return;
    }
    model = models[0];
    const slOrderId = order.orderId;
    const slAveragePrice = order.averagePrice;
    const slOrderStatus = order.orderStatus;

    if (slOrderStatus === 'FILLED') {
      await this.phase2SlOrderFilled({
        model,
        slOrderId,
        slAveragePrice,
      });
    }
    if (slOrderStatus === 'PARTIALLY_FILLED') {
      await this.phase2TpSlOrdersPartiallyFilled({
        slOrderId,
      });
    }
  }

  // ====== Helpers ======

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

  async getTradeInfo(orderId: number): Promise<OrderInfo> {
    const userTrades: FuturesPositionTrade[] =
      await this.binanceService.getAccountTrades({
        symbol: this.symbol,
        orderId,
      });

    const commissions: CommissionTrade[] =
      Common.aggregateCommissions(userTrades);

    const trade: AggregatedTrade = Common.aggregateTrades(userTrades);

    return {
      commissions,
      trade,
    };
  }

  errorMsg(errorMsg: string) {
    this.logger.error(errorMsg);
    void HhllUtTgService.sendTgMsgError({
      tgService: this.tgService,
      errorMsg,
    });
  }

  // ====== Test functions ======
  async testOpenPosition(side: 'BUY' | 'SELL') {
    try {
      // Use current ticker price as reference only
      const ticker_ = await this.binanceService.getSymbolPriceTicker({
        symbol: this.symbol,
      });
      const tickerArr = Array.isArray(ticker_) ? ticker_ : [ticker_];
      const refPrice = Number((tickerArr[0] as { price: string }).price);
      const pct = 0.00005; // 0.5% = 0.005

      // Round to PRICE_FILTER tick size to avoid precision issues
      const exchangeInfo: FuturesExchangeInfo =
        await this.binanceService.getExchangeInfo();
      const symbolInfo = exchangeInfo.symbols.find(
        (s) => s.symbol === this.symbol,
      );
      const priceFilter = symbolInfo?.filters.find(
        (f) => (f as any).filterType === 'PRICE_FILTER',
      ) as { tickSize: string } | undefined;

      const tickStr = priceFilter?.tickSize ?? '0.01';
      const tickSizeBig = new Big(tickStr);
      const tickDecimals = tickStr.includes('.')
        ? tickStr.split('.')[1].replace(/0+$/, '').length
        : 0;
      const roundToTick = (value: number): number => {
        if (tickSizeBig.lte(0)) return value;
        const steps = new Big(value).div(tickSizeBig);
        const roundedSteps = steps.round(0, Big.roundHalfUp);
        const rounded = roundedSteps.times(tickSizeBig);
        return Number(rounded.toFixed(tickDecimals, Big.roundDown));
      };

      const slPrice = roundToTick(
        side === 'BUY' ? refPrice * (1 - pct) : refPrice * (1 + pct),
      );
      const tpPrice = roundToTick(
        side === 'BUY' ? refPrice * (1 + pct) : refPrice * (1 - pct),
      );

      const sizing = await this.computePositionSize();
      if ('reason' in sizing) {
        this.logger.warn(`testOpenPosition sizing failed: ${sizing.reason}`);
        return;
      }

      await this.phase1OpenPosition(side, slPrice, tpPrice, sizing.quantity);
      this.logger.log(
        `testOpenPosition executed: side=${side}, SL=${slPrice}, TP=${tpPrice}, qty=${sizing.quantity}`,
      );
    } catch (e) {
      this.logger.error(e);
    }
  }
}
