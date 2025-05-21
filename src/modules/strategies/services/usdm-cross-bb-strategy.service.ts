import { Injectable, Logger } from '@nestjs/common';
import { EMA, BollingerBands } from 'technicalindicators';
import { BinanceApiService } from 'src/modules/binance/binance-api.service';
import { BinanceUsdmService } from 'src/modules/binance/binance-usdm.service';
import { UsdmCrossBbStrategyDbService } from 'src/modules/db/services/usdm-cross-bb-strategy-db.service';
import { CommonCalcService } from 'src/modules/strategies/services/common-calc.service';
import { TelegramService } from 'src/modules/telegram/telegram.service';
import config from 'src/config';
import { EnabledOnly } from '../../../common/decorators/enabled-only';
import { Kline, SymbolPrice, WebsocketClient } from 'binance';
import {
  FuturesAccountBalance,
  FuturesExchangeInfo,
  FuturesPositionTrade,
  FuturesSymbolExchangeInfo,
  OrderResult,
  SetLeverageResult,
} from 'binance/lib/types/futures';
import Big from 'big.js';
import {
  WsMessageFuturesUserDataTradeUpdateEventFormatted,
  WsMessageKlineFormatted,
} from 'binance/lib/types/websockets';
import { KlineInterval, SymbolLotSizeFilter } from 'binance/lib/types/shared';
import {
  UsdMCrossBBStrategy,
  CrossBBStatus,
  CrossBbActiveStatuses,
} from 'src/modules/db/schemas/usdm-cross-bb-strategy.schema';
import * as dayjs from 'dayjs';
import { randomString } from '../../../helpers/random';
import {
  AggregatedTrade,
  CommissionTrade,
  OrderInfo,
  PnlResult,
} from '../../../types/trade';

type WsTradeUpdateEvent = WsMessageFuturesUserDataTradeUpdateEventFormatted; // SHORTER NAME

@Injectable()
export class UsdmCrossBbStrategyService {
  private readonly logger = new Logger(UsdmCrossBbStrategyService.name);
  private wsClient?: WebsocketClient;
  tasksForPhase1Processing = false;
  serviceStartedTime = dayjs();
  lastWsDelayErrorMsg = null;
  lastHandledKlineEndTime = 0;
  market: 'usdm' | 'spot' | 'coinm' = 'usdm';
  handlingCanceledLimitOrder = false;

  // Config from env
  isEnabled = config.strategies.usdMCrossBB.isEnabled;
  symbol = config.strategies.usdMCrossBB.symbol;
  baseAsset = config.strategies.usdMCrossBB.baseAsset;
  quoteAsset = config.strategies.usdMCrossBB.quoteAsset;
  assetValueType = config.strategies.usdMCrossBB.assetValueType;
  marginAssetValue = config.strategies.usdMCrossBB.marginAssetValue;
  klinesInterval: KlineInterval = config.strategies.usdMCrossBB.klinesInterval;
  klinesLimit = config.strategies.usdMCrossBB.klinesLimit;
  maxPrecision = config.strategies.usdMCrossBB.maxPrecision;
  leverage = config.strategies.usdMCrossBB.leverage;
  takeProfit = config.strategies.usdMCrossBB.takeProfit;
  stopLoss = config.strategies.usdMCrossBB.stopLoss;
  maxDelayForNewKlineSec = config.strategies.usdMCrossBB.maxDelayForNewKlineSec;
  orderExpirationSec = config.strategies.usdMCrossBB.orderExpirationSec;
  minNotional = config.strategies.usdMCrossBB.minNotional;
  minQty = config.strategies.usdMCrossBB.minQty;

  constructor(
    private binanceApiService: BinanceApiService,
    private binanceService: BinanceUsdmService,
    private usdMCrossBBDbService: UsdmCrossBbStrategyDbService,
    private calc: CommonCalcService,
    private tgService: TelegramService,
  ) {}

  @EnabledOnly()
  async onApplicationBootstrap() {
    await this.connectToWsForListening();
  }

  @EnabledOnly()
  cronCheckWsDataStreaming() {
    let errorMsg: string | null = null;
    const now = dayjs();

    // Convert the service start time to a dayjs object (if it's not already)
    const serviceStarted = dayjs(this.serviceStartedTime);

    // If no events have been processed (lastHandledKlineEndTime equals 0)
    // and more than 7 minutes have passed since the service started, throw an error.
    if (
      this.lastHandledKlineEndTime === 0 &&
      now.isAfter(serviceStarted.add(7, 'minute'))
    ) {
      errorMsg = `USDⓈ-M Futures - The app has started, but more than 7 minutes have passed without processing any kline events.`;
    }
    // If there is a last processed event time, check that no more than 7 minutes have passed since then.
    else if (this.lastHandledKlineEndTime !== 0) {
      const lastHandled = dayjs(this.lastHandledKlineEndTime);
      if (now.isAfter(lastHandled.add(7, 'minute'))) {
        errorMsg = `USDⓈ-M Futures - More than 7 minutes have passed since the last processed kline event.`;
      }
    }

    // Send the error only if it hasn't been logged in the last 15 minutes.
    if (errorMsg) {
      if (
        this.lastWsDelayErrorMsg &&
        now.isBefore(dayjs(this.lastWsDelayErrorMsg).add(15, 'minute'))
      ) {
        return;
      }

      this.errorMsg(errorMsg);
      this.lastWsDelayErrorMsg = now.valueOf();
    }
  }

  @EnabledOnly()
  async checkTasksForPhase1() {
    if (this.tasksForPhase1Processing) return;
    this.logger.log('USDⓈ-M Futures - Check tasks for phase 1');

    try {
      this.tasksForPhase1Processing = true;

      const areActiveTradingDeals = await this.usdMCrossBBDbService.exists({
        status: {
          $in: CrossBbActiveStatuses,
        },
      });

      if (!areActiveTradingDeals) {
        await this.binanceService.testConnectivity();

        await this.checkConditions();
      }
    } catch (e) {
      this.logger.error(e);
    } finally {
      this.tasksForPhase1Processing = false;
    }
  }

  async checkConditions() {
    const klines: Kline[] = await this.binanceService.getKlines({
      symbol: this.symbol,
      interval: this.klinesInterval,
      limit: this.klinesLimit,
    });

    /* ───── 2.We are removing live candle ───── */
    const now = dayjs();
    const closedKlines = klines.filter((k) => dayjs(k[6]).isBefore(now));

    const { closePrices } = this.calc.volumesAndClosesFromKlines(closedKlines);

    // eslint-disable-next-line @typescript-eslint/no-unsafe-call,@typescript-eslint/no-unsafe-member-access
    const emaFast: number = EMA.calculate({
      period: 30,
      values: closePrices,
    }).at(-1);
    // eslint-disable-next-line @typescript-eslint/no-unsafe-call,@typescript-eslint/no-unsafe-member-access
    const emaSlow = EMA.calculate({ period: 50, values: closePrices }).at(-1);

    const last15 = closePrices.slice(-15); // как в Python-примере
    const [{ lower: BBL, upper: BBU }] = BollingerBands.calculate({
      period: 15,
      values: last15,
      stdDev: 1.5,
    });
    const price = last15.at(-1);

    this.logger.log('Conditions', {
      price,
      emaFast,
      emaSlow,
      BBL,
      BBU,
    });

    if (emaSlow < emaFast && price < BBL) {
      await this.phase1OpeningPosition('SELL');
      this.logger.log('Opening SHORT position was triggered');
    } else if (emaSlow > emaFast && price > BBU) {
      await this.phase1OpeningPosition('BUY');
      this.logger.log('Opening LONG position was triggered');
    }
  }

  async phase1OpeningPosition(side: 'SELL' | 'BUY') {
    try {
      this.logger.log('START_TIME', dayjs().format());
      const settingsPrepared: boolean = await this.prepareSettings();
      if (!settingsPrepared) {
        this.errorMsg(
          `USDⓈ-M Futures - Phase 1, Leverage or hedge mode wasn't set`,
        );
        return null;
      }

      await this.cancelAllOrdersAndOpenedPositions();

      const exchangeInfo: FuturesExchangeInfo =
        await this.binanceService.getExchangeInfo();
      const lotSizeFilter: SymbolLotSizeFilter = this.getLotSizeFilter(
        exchangeInfo,
        this.symbol,
      );
      const decimals: number = this.getDecimals(
        lotSizeFilter.stepSize.toString(),
      );

      const ticker_ = await this.binanceService.getSymbolPriceTicker({
        symbol: this.symbol,
      });
      const ticker: SymbolPrice = Array.isArray(ticker_) ? ticker_[0] : ticker_;

      const balances: FuturesAccountBalance[] =
        await this.binanceService.getBalanceV3();
      const quoteAssetBalance: FuturesAccountBalance = balances.find(
        (item) => item.asset === this.quoteAsset,
      );

      const amount: string =
        this.assetValueType === 'percent'
          ? new Big(quoteAssetBalance.availableBalance)
              .times(new Big(this.marginAssetValue).div(100))
              .toFixed(this.maxPrecision, Big.roundDown)
          : this.marginAssetValue;
      const leveragedQuoteBalance = new Big(amount).mul(this.leverage);

      if (leveragedQuoteBalance.lt(this.minNotional)) {
        this.errorMsg(
          `USDⓈ-M Futures - Order too small. Must be at least $${this.minNotional}. MIN_NOTIONAL`,
        );
        return;
      }

      const baseAssetAmount = leveragedQuoteBalance
        .div(ticker.price)
        .toFixed(decimals, Big.roundDown);

      const baseAssetAmountBig = new Big(baseAssetAmount);
      if (baseAssetAmountBig.lte(0) || baseAssetAmountBig.lt(this.minQty)) {
        const errorMsg = 'USDⓈ-M Futures - Amount less then required minimal';
        this.logger.error(errorMsg, {
          baseAssetAmount,
          quoteBalance: quoteAssetBalance.availableBalance,
          quoteBalanceLeveraged: leveragedQuoteBalance.toString(),
        });
        this.sendTgMsgError(errorMsg);
        return;
      }

      const positionSide = side === 'SELL' ? 'SHORT' : 'LONG';
      const clientOrderId = randomString(20);
      const type = 'LIMIT';

      const doc = await this.usdMCrossBBDbService.create({
        symbol: this.symbol,
        baseAsset: this.baseAsset,
        quoteAsset: this.quoteAsset,
        status: CrossBBStatus.Started,
        phase1Type: type,
        phase1ClientOrderId: clientOrderId,
        phase1Side: side,
        phase1PositionSide: positionSide,
        phase1OrigQty: baseAssetAmount,
      });

      const positionOrder = await this.binanceService.submitNewOrder({
        symbol: this.symbol,
        side,
        positionSide,
        type,
        quantity: +baseAssetAmount,
        price: +ticker.price,
        timeInForce: 'GTC',
        newClientOrderId: clientOrderId,
      });

      // @ts-ignore
      await this.usdMCrossBBDbService.update(doc._id, {
        phase1OrderId: positionOrder.orderId,
        phase1Timestamp: positionOrder.updateTime,
      });

      this.logger.log('Phase 1 doc', doc);
    } catch (err) {
      this.logger.error(err);
      this.errorMsg('USDⓈ-M Futures - Error while trying to open orders');
    }
  }

  async phase1WsCheckOpeningPosition(order: WsTradeUpdateEvent) {
    const dbModel = await this.usdMCrossBBDbService.findOne({
      $or: [
        { phase1OrderId: order.order?.orderId },
        { phase1ClientOrderId: order.order?.clientOrderId },
      ],
    });
    if (dbModel && order.order.orderStatus === 'FILLED') {
      await this.usdMCrossBBDbService.update(
        // @ts-ignore
        dbModel._id,
        {
          status: CrossBBStatus.Phase1LimitOrderFullFilled,
          phase1OrderId: order.order?.orderId,
          phase1AvgPrice: order.order.averagePrice,
          phase1ExecutedQty:
            order.order?.orderFilledAccumulatedQuantity?.toString(),
          phase1SourceOfOrderConfirm: 'ws',
        },
      );
      this.phase2OpeningTpSlOrders();
    }

    if (dbModel && order.order.orderStatus === 'CANCELED') {
      this.phase1WsHandleCanceledLimitOrder(order);
    }
  }

  async phase1CronCheckOpeningPosition() {
    let model: UsdMCrossBBStrategy | null = null;

    try {
      const models = await this.usdMCrossBBDbService.findAll({
        status: CrossBBStatus.Started,
        symbol: this.symbol,
      });
      if (models.length === 0) return;
      if (models.length > 1) {
        this.errorMsg(
          `USDⓈ-M Futures - Phase 1, more than 1 limit orders placed in database`,
        );
        return;
      }
      model = models[0];

      const isExpired = dayjs()
        .subtract(this.orderExpirationSec, 'second')
        .isAfter(model.phase1Timestamp, 'millisecond');

      if (!isExpired) {
        // Проверяем статус ордера и если он filled то обновляем в бд
        const order = await this.binanceService.getOrder({
          symbol: this.symbol,
          origClientOrderId: model.phase1ClientOrderId,
        });
        if (order.status === 'FILLED') {
          await this.usdMCrossBBDbService.update(
            // @ts-ignore
            model._id,
            {
              status: CrossBBStatus.Phase1LimitOrderFullFilled,
              phase1AvgPrice: order.avgPrice,
              phase1SourceOfOrderConfirm: 'fn',
              phase1ExecutedQty: order.executedQty.toString(),
            },
          );
          this.phase2OpeningTpSlOrders();
        }
      }

      if (isExpired) {
        // Close all positions if order is not fullfilled
        await this.usdMCrossBBDbService.update(
          // @ts-ignore
          model._id,
          {
            status: CrossBBStatus.Phase1LimitOrderCancelled,
          },
        );
        await this.cancelAllOrdersAndOpenedPositions();
      }
    } catch (e) {
      this.logger.error(e);
      this.errorMsg(
        `USDⓈ-M Futures - Error cron check opening position. Check logs for detail.`,
      );
      // eslint-disable-next-line @typescript-eslint/no-unsafe-member-access
      const errMsg = e?.message as string;
      if (model && errMsg) {
        await this.usdMCrossBBDbService.update(
          // @ts-ignore
          model._id,
          { status: CrossBBStatus.Error },
          { errorMessages: errMsg },
        );
      }
    }
  }

  async phase1CronHandleCanceledLimitOrder() {
    try {
      const models = await this.usdMCrossBBDbService.findAll({
        status: CrossBBStatus.Phase1LimitOrderCancelled,
        symbol: this.symbol,
      });
      if (models.length === 0) return;
      if (models.length > 1) {
        this.errorMsg(
          `USDⓈ-M Futures - Phase 1, more than 1 cancelled limit orders placed in database`,
        );
        return;
      }
      const model = models[0];

      const order = await this.binanceService.getOrder({
        symbol: this.symbol,
        origClientOrderId: model.phase1ClientOrderId,
      });

      const orderStatus = order.status;
      const executedQty = order.executedQty.toString();

      await this.handleCancelledLimitOrder({
        model,
        orderStatus,
        executedQty,
      });
    } catch (e) {
      this.logger.error(e);
    }
  }

  async phase1WsHandleCanceledLimitOrder(order: WsTradeUpdateEvent) {
    try {
      const models = await this.usdMCrossBBDbService.findAll({
        status: CrossBBStatus.Phase1LimitOrderCancelled,
        phase1OrderId: order.order.orderId,
        symbol: this.symbol,
      });
      if (models.length === 0) return;
      if (models.length > 1) {
        this.errorMsg(
          `USDⓈ-M Futures - Phase 1, more than 1 cancelled limit orders placed in database`,
        );
        return;
      }
      const model = models[0];

      const orderStatus = order.order.orderStatus;
      const executedQty = order.order.orderFilledAccumulatedQuantity.toString();

      await this.handleCancelledLimitOrder({
        model,
        orderStatus,
        executedQty,
      });
    } catch (e) {
      this.logger.error(e);
    }
  }

  async handleCancelledLimitOrder({
    model,
    orderStatus,
    executedQty,
  }: {
    model: UsdMCrossBBStrategy;
    orderStatus: string;
    executedQty: string;
  }) {
    if (orderStatus === 'CANCELED') {
      if (new Big(executedQty).gt(0)) {
        await this.usdMCrossBBDbService.update(
          // @ts-ignore
          model._id,
          {
            status: CrossBBStatus.Phase1LimitOrderFilledPartially,
            phase1ExecutedQty: executedQty,
          },
        );
        this.phase2OpeningTpSlOrders();
      } else {
        await this.usdMCrossBBDbService.update(
          // @ts-ignore
          model._id,
          {
            status: CrossBBStatus.Phase1ErrorLimitOrderWasNotFilled,
          },
        );
      }
    }
  }

  async phase2OpeningTpSlOrders() {
    let model: UsdMCrossBBStrategy | null = null;
    try {
      const models = await this.usdMCrossBBDbService.findAll({
        symbol: this.symbol,
        status: CrossBBStatus.Phase1LimitOrderFullFilled,
      });

      if (models.length === 0) return;
      if (models.length > 1) {
        this.errorMsg(
          `USDⓈ-M Futures - Phase 2, more than 1 full filled limit orders placed in database`,
        );
        return;
      }

      model = models[0];

      const isLong = model.phase1Side === 'BUY';

      // TODO Math.floor Working only for high price symbols
      const stopPrice = Math.floor(
        model.phase1AvgPrice *
          (isLong ? 1 - this.stopLoss / 100 : 1 + this.stopLoss / 100),
      );
      const takePrice = Math.floor(
        model.phase1AvgPrice *
          (isLong ? 1 + this.takeProfit / 100 : 1 - this.takeProfit / 100),
      );

      const positionSide = isLong ? 'LONG' : 'SHORT';
      const oppositeSide = isLong ? 'SELL' : 'BUY';

      const stopOrderPromise = this.binanceService.submitNewOrder({
        symbol: this.symbol,
        side: oppositeSide,
        positionSide,
        type: 'STOP_MARKET',
        quantity: +model.phase1ExecutedQty,
        stopPrice,
        workingType: 'MARK_PRICE',
      });
      const takeProfitPromise = this.binanceService.submitNewOrder({
        symbol: this.symbol,
        side: oppositeSide,
        positionSide,
        type: 'TAKE_PROFIT',
        quantity: +model.phase1ExecutedQty,
        price: takePrice,
        stopPrice: takePrice,
        workingType: 'MARK_PRICE',
      });

      const [stopLossOrder, takeProfitOrder] = await Promise.all([
        stopOrderPromise,
        takeProfitPromise,
      ]);

      if (
        ['NEW', 'PARTIALLY_FILLED', 'FILLED'].includes(stopLossOrder.status) &&
        ['NEW', 'PARTIALLY_FILLED', 'FILLED'].includes(takeProfitOrder.status)
      ) {
        // @ts-ignore
        await this.usdMCrossBBDbService.update(model._id, {
          status: CrossBBStatus.Phase2TpSlOrdersPlaced,
          tpOrderId: takeProfitOrder.orderId,
          tpType: takeProfitOrder.origType,
          tpSide: takeProfitOrder.side,
          tpPositionSide: takeProfitOrder.positionSide,
          tpTimestamp: takeProfitOrder.updateTime,
          tpOrigQty: takeProfitOrder.origQty,
          slOrderId: stopLossOrder.orderId,
          slType: stopLossOrder.origType,
          slSide: stopLossOrder.side,
          slPositionSide: stopLossOrder.positionSide,
          slTimestamp: stopLossOrder.updateTime,
          slOrigQty: stopLossOrder.origQty,
        });
      } else {
        // TODO if order partially filled for example
        this.errorMsg(`USDⓈ-M Futures - TP SL Orders partially filled`);
      }
      const quoteQtyAmount = new Big(model.phase1AvgPrice).times(
        model.phase1ExecutedQty,
      );
      this.sendTgMsgPositionOpened({
        positionSide: model.phase1PositionSide,
        symbol: this.symbol,
        orderId: model.phase1OrderId,
        baseQtyAmount: model.phase1ExecutedQty,
        quoteQtyAmount: quoteQtyAmount.toFixed(2),
        entryPrice: model.phase1AvgPrice.toString(),
        tpPrice: takePrice.toString(),
        slPrice: stopPrice.toString(),
        baseAsset: this.baseAsset,
        quoteAsset: this.quoteAsset,
        leverage: this.leverage,
        timestamp: dayjs().valueOf(),
      });

      this.logger.log('END_TIME', dayjs().format());
    } catch (e) {
      // eslint-disable-next-line @typescript-eslint/no-unsafe-member-access
      if (e?.code === -2010) {
        this.errorMsg(`USDⓈ-M Futures - Order would immediately trigger.`);
      }
      this.logger.error(e);
      this.errorMsg(`USDⓈ-M Futures - Error opening tp sl orders`);

      // eslint-disable-next-line @typescript-eslint/no-unsafe-member-access
      const errMsg = e?.message as string;
      if (model && errMsg) {
        await this.usdMCrossBBDbService.update(
          // @ts-ignore
          model._id,
          { status: CrossBBStatus.Error },
          { errorMessages: errMsg },
        );
      }
    }
  }

  async phase2CronCheckTpSlOrders() {
    const models = await this.usdMCrossBBDbService.findAll({
      status: CrossBBStatus.Phase2TpSlOrdersPlaced,
    });
    if (models.length === 0) return;
    if (models.length > 1) {
      this.errorMsg(
        `USDⓈ-M Futures - Phase 2, cron check, more than 1 tp/sl orders placed in database`,
      );
      return;
    }
    const model = models[0];
    try {
      const tpOrderId = model.tpOrderId;
      const tpOrder = await this.binanceService.getOrder({
        symbol: this.symbol,
        orderId: tpOrderId,
      });
      if (tpOrder.status === 'FILLED') {
        await this.tpOrderFilled({
          model,
          tpOrderId,
          tpAveragePrice: +tpOrder.avgPrice,
          sourceOfOrderConfirm: 'fn',
        });
        return;
      }

      const slOrderId = model.slOrderId;
      const slOrder = await this.binanceService.getOrder({
        symbol: this.symbol,
        orderId: slOrderId,
      });
      if (slOrder.status === 'FILLED') {
        await this.slOrderFilled({
          model,
          slOrderId,
          slAveragePrice: +tpOrder.avgPrice,
          sourceOfOrderConfirm: 'fn',
        });
        return;
      }

      if (
        tpOrder.status === 'PARTIALLY_FILLED' ||
        slOrder.status === 'PARTIALLY_FILLED'
      ) {
        await this.tpSlOrdersPartiallyFilled({
          slOrderId,
          tpOrderId,
          slOrder,
          tpOrder,
        });
      }

      if (tpOrder.status === 'CANCELED' || slOrder.status === 'CANCELED') {
        await this.usdMCrossBBDbService.update(
          // @ts-ignore
          model._id,
          {
            status: CrossBBStatus.Error,
          },
          {
            errorMessages: 'Tp/Sl orders was cancelled',
          },
        );
        // TODO Add tg notification
      }
    } catch (e) {
      this.logger.error(e);
    }
  }

  async slOrderFilled({
    model,
    slOrderId,
    slAveragePrice,
    sourceOfOrderConfirm,
  }: {
    model: UsdMCrossBBStrategy;
    slOrderId: number;
    slAveragePrice: number;
    sourceOfOrderConfirm: 'ws' | 'fn';
  }) {
    // @ts-ignore
    await this.usdMCrossBBDbService.update(model._id, {
      status: CrossBBStatus.Phase2SlOrderFilled,
      slAvgPrice: slAveragePrice,
      slSourceOfOrderConfirm: sourceOfOrderConfirm,
    });

    const phase1OrderInfo: OrderInfo = await this.getTradeInfo(
      model.phase1OrderId,
    );

    const phase2SlOrderInfo: OrderInfo = await this.getTradeInfo(slOrderId);

    // @ts-ignore
    await this.usdMCrossBBDbService.update(model._id, {
      phase1OrderInfo: phase1OrderInfo,
      slOrderInfo: phase2SlOrderInfo,
    });

    const pnl: PnlResult = this.calcPnlForOrders({
      phase1Order: phase1OrderInfo,
      phase2SlOrder: phase2SlOrderInfo,
      positionSide: model.phase1PositionSide,
    });

    const exitBaseQtyAmount = model.slOrigQty;
    const exitQuoteQtyAmount = new Big(exitBaseQtyAmount).times(slAveragePrice);
    this.sendTgMsgTpSlOrderPerformed({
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
      timestamp: dayjs().valueOf(),
    });
    setTimeout(() => {
      this.cancelAllOrdersAndOpenedPositions();
    }, 5000);
  }

  async tpOrderFilled({
    model,
    tpOrderId,
    tpAveragePrice,
    sourceOfOrderConfirm,
  }: {
    model: UsdMCrossBBStrategy;
    tpOrderId: number;
    tpAveragePrice: number;
    sourceOfOrderConfirm: 'ws' | 'fn';
  }) {
    // @ts-ignore
    await this.usdMCrossBBDbService.update(model._id, {
      status: CrossBBStatus.Phase2TpOrderFilled,
      tpAvgPrice: tpAveragePrice,
      tpSourceOfOrderConfirm: sourceOfOrderConfirm,
    });

    const phase1OrderInfo: OrderInfo = await this.getTradeInfo(
      model.phase1OrderId,
    );

    const phase2TpOrderInfo: OrderInfo = await this.getTradeInfo(tpOrderId);

    // @ts-ignore
    await this.usdMCrossBBDbService.update(model._id, {
      phase1OrderInfo: phase1OrderInfo,
      tpOrderInfo: phase2TpOrderInfo,
    });

    const pnl: PnlResult = this.calcPnlForOrders({
      phase1Order: phase1OrderInfo,
      phase2TpOrder: phase2TpOrderInfo,
      positionSide: model.phase1PositionSide,
    });

    const exitBaseQtyAmount = model.tpOrigQty;
    const exitQuoteQtyAmount = new Big(exitBaseQtyAmount).times(tpAveragePrice);
    this.sendTgMsgTpSlOrderPerformed({
      positionSide: model.phase1PositionSide,
      symbol: this.symbol,
      orderId: model.phase1OrderId,
      exitBaseQtyAmount: exitBaseQtyAmount,
      exitQuoteQtyAmount: exitQuoteQtyAmount.toFixed(2, 0),
      tpOrderId,
      exitPrice: tpAveragePrice.toString(),
      baseAsset: this.baseAsset,
      quoteAsset: this.quoteAsset,
      netPnl: pnl.netPnl,
      timestamp: dayjs().valueOf(),
    });
    setTimeout(() => {
      this.cancelAllOrdersAndOpenedPositions();
    }, 5000);
  }

  async tpSlOrdersPartiallyFilled({
    tpOrderId,
    slOrderId,
    tpOrder,
    slOrder,
  }: {
    tpOrderId?: number;
    slOrderId?: number;
    tpOrder?: OrderResult;
    slOrder?: OrderResult;
  }) {
    const models = await this.usdMCrossBBDbService.findAll({
      status: CrossBBStatus.Phase2TpSlOrdersPlaced,
      $or: [{ tpOrderId }, { slOrderId }],
    });
    if (models.length === 0) return;
    if (models.length > 1) {
      this.errorMsg(
        `USDⓈ-M Futures - Phase 2, more than 1 tp/sl partially orders placed in database tpOrderId: ${tpOrderId}, slOrderId: ${slOrderId}`,
      );
      return;
    }
    const model = models[0];
    try {
      const slOrder_ =
        slOrder ||
        (await this.binanceService.getOrder({
          symbol: this.symbol,
          orderId: +model.slOrderId,
        }));
      const tpOrder_ =
        tpOrder ||
        (await this.binanceService.getOrder({
          symbol: this.symbol,
          orderId: +model.tpOrderId,
        }));
      const totalExecuted = new Big(slOrder_.executedQty).plus(
        tpOrder_.executedQty,
      );

      if (totalExecuted.eq(model.phase1ExecutedQty)) {
        // @ts-ignore
        await this.usdMCrossBBDbService.update(model._id, {
          status: CrossBBStatus.Phase2ErrorTpSlOrdersFilledPartially,
        });
        this.sendTgMsgTpSlPartiallyFilled({
          symbol: this.symbol,
          orderId: model.phase1OrderId,
          tpOrderId: model.tpOrderId,
          tpExecutedQty: tpOrder_.executedQty.toString(),
          slOrderId: model.slOrderId,
          slExecutedQty: slOrder_.executedQty.toString(),
          timestamp: dayjs().valueOf(),
        });
      }
    } catch (e) {
      this.errorMsg(
        `USDⓈ-M Futures - Phase 2, error handling partially filled tp/sl orders`,
      );
      this.logger.error(e);
    }
  }

  async handleWsEventTPOrder(event: WsTradeUpdateEvent) {
    const models = await this.usdMCrossBBDbService.findAll({
      status: CrossBBStatus.Phase2TpSlOrdersPlaced,
      tpOrderId: event.order.orderId,
    });
    if (!['FILLED', 'PARTIALLY_FILLED'].includes(event.order.orderStatus))
      return;

    if (models.length === 0) return;
    if (models.length > 1) {
      this.errorMsg(
        `USDⓈ-M Futures - Phase 2, more than 1 tp orders placed in database tpOrderId: ${event.order.orderId}`,
      );
      return;
    }
    const model = models[0];
    const tpOrderId = event.order.orderId;
    const tpAveragePrice = event.order.averagePrice;
    const tpOrderStatus = event.order.orderStatus;

    if (tpOrderStatus === 'FILLED') {
      await this.tpOrderFilled({
        model,
        tpOrderId,
        tpAveragePrice,
        sourceOfOrderConfirm: 'ws',
      });
    }
    if (tpOrderStatus === 'PARTIALLY_FILLED') {
      await this.tpSlOrdersPartiallyFilled({
        tpOrderId,
      });
    }
  }

  async handleWsEventSLOrder(event: WsTradeUpdateEvent) {
    const models = await this.usdMCrossBBDbService.findAll({
      status: CrossBBStatus.Phase2TpSlOrdersPlaced,
      slOrderId: event.order.orderId,
    });
    if (!['FILLED', 'PARTIALLY_FILLED'].includes(event.order.orderStatus))
      return;

    if (models.length === 0) return;
    if (models.length > 1) {
      this.errorMsg(
        `USDⓈ-M Futures - Phase 2, more than 1 sl orders placed in database slOrderId: ${event.order.orderId}`,
      );
      return;
    }

    const model = models[0];
    const slOrderId = event.order.orderId;
    const slAveragePrice = event.order.averagePrice;
    const slOrderStatus = event.order.orderStatus;

    if (slOrderStatus === 'FILLED') {
      await this.slOrderFilled({
        model,
        slOrderId,
        slAveragePrice,
        sourceOfOrderConfirm: 'ws',
      });
    }
    if (slOrderStatus === 'PARTIALLY_FILLED') {
      await this.tpSlOrdersPartiallyFilled({
        slOrderId,
      });
    }
  }

  handleWsEventOrderTradeUpdate(event: WsTradeUpdateEvent) {
    this.logger.log('handleWsEventOrderTradeUpdate event', event);
    if (event.order.orderType === 'LIMIT') {
      this.phase1WsCheckOpeningPosition(event);
    }

    if (event.order.originalOrderType === 'STOP_MARKET') {
      this.handleWsEventSLOrder(event);
    }

    if (event.order.originalOrderType === 'TAKE_PROFIT') {
      this.handleWsEventTPOrder(event);
    }
  }

  handleWsEventKline(event: WsMessageKlineFormatted) {
    const now = dayjs();

    // If we didn't handle this end time before
    if (event.kline.endTime > this.lastHandledKlineEndTime) {
      const timeCurrentWithShift = now.subtract(
        this.maxDelayForNewKlineSec,
        'second',
      );

      if (timeCurrentWithShift.isBefore(event.kline.endTime)) {
        if (this.lastHandledKlineEndTime === 0 && !event.kline.final) return;
        this.lastHandledKlineEndTime = event.kline.endTime;
        this.checkTasksForPhase1();
      } else {
        // Restrict error messaging one time in 5 minutes
        if (now.diff(dayjs(this.lastWsDelayErrorMsg), 'minute') >= 5) {
          this.errorMsg('USDⓈ-M Futures - Ws sockets kline event has delay');
          this.lastWsDelayErrorMsg = now.valueOf();
        }
      }
    }
  }

  async connectToWsForListening() {
    this.wsClient = this.binanceApiService.getWsClient();

    this.wsClient.on(
      'formattedMessage',
      (data: WsTradeUpdateEvent | WsMessageKlineFormatted) => {
        const isEventTradeUpdate =
          data?.eventType === 'ORDER_TRADE_UPDATE' && data.wsMarket === 'usdm';
        if (isEventTradeUpdate) {
          this.handleWsEventOrderTradeUpdate(data);
        }

        if (data?.eventType === 'kline') {
          this.handleWsEventKline(data);
        }
      },
    );

    await this.wsClient.subscribeUsdFuturesUserDataStream();

    await this.wsClient.subscribeKlines(
      this.symbol,
      this.klinesInterval,
      this.market,
    );
  }

  async getTradeInfo(orderId: number): Promise<OrderInfo> {
    const userTrades: FuturesPositionTrade[] =
      await this.binanceService.getAccountTrades({
        symbol: this.symbol,
        orderId,
      });

    const commissions: CommissionTrade[] =
      this.aggregateCommissions(userTrades);

    const trade: AggregatedTrade = this.aggregateTrades(userTrades);

    return {
      commissions,
      trade,
    };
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

  calcPnlForOrders({
    phase1Order,
    phase2TpOrder,
    phase2SlOrder,
    positionSide,
  }: {
    phase1Order: OrderInfo;
    phase2TpOrder?: OrderInfo;
    phase2SlOrder?: OrderInfo;
    positionSide: 'LONG' | 'SHORT';
  }): PnlResult {
    // 1) entry
    const entryQuote = new Big(phase1Order.trade.totalQuoteAmount);
    const entryComObj = phase1Order.commissions.find(
      (c) => c.commissionAsset === 'USDT',
    );
    const entryComs = entryComObj
      ? new Big(entryComObj.commission)
      : new Big(0);

    // 2) exit (TP и/или SL)
    let exitQuote = new Big(0);
    let exitQty = new Big(0);
    let exitComs = new Big(0);

    if (phase2TpOrder) {
      exitQuote = exitQuote.plus(phase2TpOrder.trade.totalQuoteAmount);
      exitQty = exitQty.plus(phase2TpOrder.trade.totalQty);
      const tpComObj = phase2TpOrder.commissions.find(
        (c) => c.commissionAsset === 'USDT',
      );
      exitComs = exitComs.plus(
        tpComObj ? new Big(tpComObj.commission) : new Big(0),
      );
    }
    if (phase2SlOrder) {
      exitQuote = exitQuote.plus(phase2SlOrder.trade.totalQuoteAmount);
      exitQty = exitQty.plus(phase2SlOrder.trade.totalQty);
      const slComObj = phase2SlOrder.commissions.find(
        (c) => c.commissionAsset === 'USDT',
      );
      exitComs = exitComs.plus(
        slComObj ? new Big(slComObj.commission) : new Big(0),
      );
    }

    // 3) rawPnl: для LONG = exit – entry, для SHORT = entry – exit
    const rawPnl =
      positionSide === 'LONG'
        ? exitQuote.minus(entryQuote)
        : entryQuote.minus(exitQuote);

    // 4) netPnl = rawPnl – все комиссии
    const netPnl = rawPnl.minus(entryComs).minus(exitComs);

    // 5) средневзвешенная цена выхода
    const exitPrice = exitQty.eq(0) ? new Big(0) : exitQuote.div(exitQty);

    return {
      rawPnl: rawPnl.toString(),
      netPnl: netPnl.toString(),
      exitPrice: exitPrice.toString(),
      exitQty: exitQty.toString(),
    };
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

  aggregateCommissions(data: FuturesPositionTrade[]): CommissionTrade[] {
    const result: Record<string, Big> = {};

    for (const item of data) {
      const asset = item.commissionAsset;
      const commission = new Big(item.commission);

      if (!result[asset]) {
        result[asset] = new Big(0);
      }

      result[asset] = result[asset].plus(commission);
    }

    return Object.entries(result).map(([commissionAsset, commission]) => ({
      commission: commission.toFixed(8),
      commissionAsset,
    }));
  }

  aggregateTrades(trades: FuturesPositionTrade[]): AggregatedTrade {
    const { totalQty, totalQuoteAmount } = trades.reduce(
      (acc, { price, qty }) => {
        const q = new Big(qty);
        const p = new Big(price);
        acc.totalQty = acc.totalQty.plus(q);
        acc.totalQuoteAmount = acc.totalQuoteAmount.plus(q.times(p));
        return acc;
      },
      {
        totalQty: new Big(0),
        totalQuoteAmount: new Big(0),
      },
    );

    const aggregatedPrice = totalQty.eq(0)
      ? new Big(0)
      : totalQuoteAmount.div(totalQty);

    return {
      totalQty: totalQty.toString(),
      totalQuoteAmount: totalQuoteAmount.toString(),
      aggregatedPrice: aggregatedPrice.toString(),
    };
  }

  errorMsg(errorMsg: string) {
    this.logger.error(errorMsg);
    this.sendTgMsgError(errorMsg);
  }

  sendTgMsgTpSlPartiallyFilled({
    symbol,
    orderId,
    tpOrderId,
    tpExecutedQty,
    slOrderId,
    slExecutedQty,
    timestamp,
  }: {
    symbol: string;
    orderId: number;
    tpOrderId: number;
    tpExecutedQty: string;
    slOrderId: number;
    slExecutedQty: string;
    timestamp: number;
  }) {
    const timeFormatted = dayjs(timestamp).format('MMMM D, YYYY h:mm A');

    const text =
      `<b>USDⓈ-M Futures strategy "Cross" for ${symbol}</b> \n\n` +
      `Unsuccessful trade - Take profit and stop loss orders were partially filled\n` +
      `Position opening order id: ${orderId} \n` +
      `Take profit order id: ${tpOrderId} \n` +
      `Take profit executed qty: ${tpExecutedQty} ${this.baseAsset} \n` +
      `Stop loss order id: ${slOrderId} \n` +
      `Stop loss executed qty: ${slExecutedQty} ${this.baseAsset} \n` +
      `Time: ${timeFormatted} UTC`;
    this.tgService.sendMessage(text);
  }

  sendTgMsgPositionOpened({
    positionSide,
    symbol,
    orderId,
    baseQtyAmount,
    quoteQtyAmount,
    entryPrice,
    tpPrice,
    slPrice,
    baseAsset,
    quoteAsset,
    leverage,
    timestamp,
  }: {
    positionSide: 'LONG' | 'SHORT' | 'BOTH';
    symbol: string;
    orderId: number;
    baseQtyAmount: string;
    quoteQtyAmount: string;
    entryPrice: string;
    tpPrice: string;
    slPrice: string;
    baseAsset: string;
    quoteAsset: string;
    leverage: number;
    timestamp: number;
  }) {
    const sideEmoji = positionSide === 'LONG' ? '\u{1F4C8}' : '\u{1F4C9}';
    const timeFormatted = dayjs(timestamp).format('MMMM D, YYYY h:mm A');

    const text =
      `<b>${sideEmoji} USDⓈ-M Futures strategy "Cross" for ${symbol}</b> \n\n` +
      `${positionSide} position opened\n` +
      `Entry amount: ${baseQtyAmount} ${baseAsset}(${quoteQtyAmount} ${quoteAsset})\n` +
      `Entry price: ${entryPrice} ${quoteAsset} \n` +
      `Take profit price: ${tpPrice} ${quoteAsset} \n` +
      `Stop loss price: ${slPrice} ${quoteAsset} \n` +
      `Order id: ${orderId} \n` +
      `Leverage: ${leverage}x \n` +
      `Time: ${timeFormatted} UTC`;
    this.tgService.sendMessage(text);
  }

  sendTgMsgTpSlOrderPerformed({
    positionSide,
    symbol,
    orderId,
    exitBaseQtyAmount,
    exitQuoteQtyAmount,
    tpOrderId,
    slOrderId,
    exitPrice,
    baseAsset,
    quoteAsset,
    netPnl,
    timestamp,
  }: {
    positionSide: 'LONG' | 'SHORT' | 'BOTH';
    symbol: string;
    orderId: number;
    exitBaseQtyAmount: string;
    exitQuoteQtyAmount: string;
    tpOrderId?: number;
    slOrderId?: number;
    exitPrice: string;
    baseAsset: string;
    quoteAsset: string;
    netPnl: string;
    timestamp: number;
  }) {
    const sideEmoji = positionSide === 'LONG' ? '\u{1F4C8}' : '\u{1F4C9}';
    const timeFormatted = dayjs(timestamp).format('MMMM D, YYYY h:mm A');

    const text =
      `<b>${sideEmoji} USDⓈ-M Futures strategy "Cross" for ${symbol}</b> \n\n` +
      `${tpOrderId ? 'Take profit' : 'Stop loss'} order was triggered\n` +
      `Pnl: ${netPnl} ${quoteAsset} (without refund) \n` +
      `Exit amount: ${exitBaseQtyAmount} ${baseAsset}(${exitQuoteQtyAmount} ${quoteAsset}) \n` +
      `Exit price: ${exitPrice} ${quoteAsset}\n` +
      `Position orderId: ${orderId}\n` +
      `${tpOrderId ? 'TP' : 'SL'} order id: ${tpOrderId || slOrderId} \n` +
      `Time: ${timeFormatted} UTC`;
    this.tgService.sendMessage(text);
  }

  sendTgMsgError(errorMessage: string) {
    const text = `\u{2757} Error\n\n` + errorMessage;
    this.tgService.sendSystemMessage(text);
  }
}
