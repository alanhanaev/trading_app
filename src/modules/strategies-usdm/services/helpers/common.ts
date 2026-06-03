import {
  FuturesExchangeInfo,
  FuturesSymbolExchangeInfo,
  FuturesPositionTrade,
} from 'binance/lib/types/futures';
import { Kline } from 'binance';
import { SymbolLotSizeFilter } from 'binance/lib/types/shared';
import { Candle } from 'src/modules/strategies-usdm/types';
import Big from 'big.js';
import {
  CommissionTrade,
  AggregatedTrade,
  OrderInfo,
  PnlResult,
} from 'src/modules/strategies-usdm/types';

export class Common {
  static buildCandles(klines: Kline[]): Candle[] {
    return klines.map((k) => ({
      time: Math.floor(k[0] / 1000),
      open: +k[1],
      high: +k[2],
      low: +k[3],
      close: +k[4],
    }));
  }

  static toCandle(k: {
    startTime: number;
    open: string | number;
    high: string | number;
    low: string | number;
    close: string | number;
  }): Candle {
    return {
      time: Math.floor(Number(k.startTime) / 1000),
      open: Number(k.open),
      high: Number(k.high),
      low: Number(k.low),
      close: Number(k.close),
    };
  }

  static getLotSizeFilter(
    exchangeInfo: FuturesExchangeInfo,
    symbol: string,
  ): SymbolLotSizeFilter {
    const symbolInfo: FuturesSymbolExchangeInfo | undefined =
      exchangeInfo.symbols.find((item) => item.symbol === symbol);
    const filter = symbolInfo?.filters.find(
      (item) => (item as any).filterType === 'LOT_SIZE',
    ) as SymbolLotSizeFilter | undefined;
    if (!filter) {
      throw new Error('LOT_SIZE filter not found');
    }
    return filter;
  }

  static getDecimals(stepSize: string): number {
    const parts = stepSize.split('.');
    if (parts.length < 2) return 0;
    const fractional = parts[1].replace(/0+$/, '');
    return fractional.length;
  }

  static aggregateCommissions(data: FuturesPositionTrade[]): CommissionTrade[] {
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

  static aggregateTrades(trades: FuturesPositionTrade[]): AggregatedTrade {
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

  static calcPnlForOrders({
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
}
