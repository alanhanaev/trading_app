import { ATR } from 'technicalindicators';
import {
  Candle,
  UtAlert,
  UtBotOptions,
} from 'src/modules/strategies-usdm/types';

export class CalcUt {
  static calcUtBotAlerts(
    candles: Candle[],
    options: UtBotOptions = {},
  ): UtAlert[] {
    const { atrPeriod = 10, atrMultiplier = 2 } = options;

    if (candles.length < atrPeriod + 2) return [];

    const closes = candles.map((c) => c.close);
    const highs = candles.map((c) => c.high);
    const lows = candles.map((c) => c.low);
    const times = candles.map((c) => c.time);

    const atrArr = ATR.calculate({
      period: atrPeriod,
      high: highs,
      low: lows,
      close: closes,
    });

    const alerts: UtAlert[] = [];
    let longStop = Number.NEGATIVE_INFINITY;
    let shortStop = Number.POSITIVE_INFINITY;
    let inLong = false;
    let inShort = false;

    for (let i = atrPeriod; i < closes.length; i++) {
      const atrVal = atrArr[i - atrPeriod];
      if (atrVal === undefined) continue;

      const close = closes[i];

      longStop = Math.max(longStop, close - atrVal * atrMultiplier);
      shortStop = Math.min(shortStop, close + atrVal * atrMultiplier);

      if (close > shortStop && !inLong) {
        alerts.push({ index: i, time: times[i], price: close, signal: 'BUY' });
        inLong = true;
        inShort = false;
        longStop = close - atrVal * atrMultiplier;
      } else if (close < longStop && !inShort) {
        alerts.push({ index: i, time: times[i], price: close, signal: 'SELL' });
        inShort = true;
        inLong = false;
        shortStop = close + atrVal * atrMultiplier;
      }
    }

    return alerts;
  }
}
