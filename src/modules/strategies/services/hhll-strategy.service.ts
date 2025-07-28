import { Injectable, Logger } from '@nestjs/common';
import { BinanceSpotService } from 'src/modules/binance/binance-spot.service';
import { Kline } from 'binance';
import { KlineInterval } from 'binance/lib/types/shared';
import { ATR } from 'technicalindicators';

interface Candle {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
}

interface PivotPoint {
  index: number;
  type: 'HH' | 'LL'; // raw pivot type: high pivot or low pivot
  price: number;
  time: number;
}

// Classified pivot point relative to previous pivot of same side
interface ClassifiedPivotPoint extends PivotPoint {
  classification: 'HH' | 'HL' | 'LH' | 'LL';
}

/* Helper functions moved into class below */

// ================= UT BOT ALERTS =====================

interface UtBotOptions {
  atrPeriod?: number; // default 10
  atrMultiplier?: number; // default 2
}

type UtSignal = 'BUY' | 'SELL';

interface UtAlert {
  index: number;
  time: number;
  price: number;
  signal: UtSignal;
}

@Injectable()
export class HhllStrategyService {
  private readonly logger = new Logger(HhllStrategyService.name);

  private readonly symbol: string = 'BTCUSDT';
  private readonly interval: KlineInterval = '15m';

  // TradingView indicator parameters
  // Number of bars to the left and right that define a pivot point (default 3)
  private readonly defaultLeftBars = 4;
  private readonly defaultRightBars = 4;

  constructor(private readonly binanceService: BinanceSpotService) {}

  async onApplicationBootstrap() {
    // 1. Получаем свечи один раз
    const klines: Kline[] = await this.binanceService.getKlines(
      this.symbol,
      this.interval,
    );

    const candles: Candle[] = this.buildCandles(klines);

    // 2. HH/HL/LH/LL анализ
    const hhll = this.calcHhLl(
      candles,
      this.defaultLeftBars,
      this.defaultRightBars,
    );

    // 3. UT Bot Alerts на те же свечах
    const alerts = this.calcUtBotAlerts(candles);

    this.logger.debug('HHLL summary', hhll.uniqueSets);

    if (alerts.length > 0) {
      this.logger.log(`UT Bot Alerts generated: ${alerts.length}`);
      this.logger.debug('UT Alerts sample', alerts.slice(-10));
    } else {
      this.logger.log('UT Bot Alerts: not enough data to generate signals');
    }
  }

  async getHhLlData(params?: {
    leftBars?: number;
    rightBars?: number;
  }): Promise<ReturnType<HhllStrategyService['calcHhLl']>> {
    const leftBars = params?.leftBars ?? this.defaultLeftBars;
    const rightBars = params?.rightBars ?? this.defaultRightBars;

    const klines: Kline[] = await this.binanceService.getKlines(
      this.symbol,
      this.interval,
    );

    const candles = this.buildCandles(klines);

    return this.calcHhLl(candles, leftBars, rightBars);
  }

  // ---------- Helper methods moved into class ----------
  private findPivotPoints(
    candles: Candle[],
    leftBars: number,
    rightBars: number,
  ): PivotPoint[] {
    const result: PivotPoint[] = [];

    for (let i = leftBars; i < candles.length - rightBars; i++) {
      const current = candles[i];
      let isHH = true;
      let isLL = true;

      for (let j = i - leftBars; j <= i + rightBars; j++) {
        if (j === i) continue;
        if (candles[j].high >= current.high) isHH = false;
        if (candles[j].low <= current.low) isLL = false;
      }

      if (isHH) {
        result.push({
          index: i,
          type: 'HH',
          price: current.high,
          time: current.time,
        });
      } else if (isLL) {
        result.push({
          index: i,
          type: 'LL',
          price: current.low,
          time: current.time,
        });
      }
    }

    return result;
  }

  private classifyPivotPoints(pivots: PivotPoint[]): ClassifiedPivotPoint[] {
    const result: ClassifiedPivotPoint[] = [];

    let lastHigh: PivotPoint | null = null;
    let lastLow: PivotPoint | null = null;

    for (const p of pivots) {
      if (p.type === 'HH') {
        const classification: 'HH' | 'LH' =
          !lastHigh || p.price > lastHigh.price ? 'HH' : 'LH';
        result.push({ ...p, classification });
        lastHigh = p;
      } else {
        const classification: 'LL' | 'HL' =
          !lastLow || p.price < lastLow.price ? 'LL' : 'HL';
        result.push({ ...p, classification });
        lastLow = p;
      }
    }

    return result;
  }

  // ---------- Core calculation shared ----------

  private buildCandles(klines: Kline[]): Candle[] {
    return klines.map((k) => ({
      time: Math.floor(k[0] / 1000),
      open: +k[1],
      high: +k[2],
      low: +k[3],
      close: +k[4],
    }));
  }

  private calcHhLl(
    candles: Candle[],
    leftBars: number,
    rightBars: number,
  ): {
    candles: Candle[];
    higherHigh: number;
    lowerLow: number;
    pivotHighs: ClassifiedPivotPoint[];
    pivotLows: ClassifiedPivotPoint[];
    higherLows: ClassifiedPivotPoint[];
    lowerHighs: ClassifiedPivotPoint[];
    uniqueSets: {
      HH: ClassifiedPivotPoint[];
      HL: ClassifiedPivotPoint[];
      LH: ClassifiedPivotPoint[];
      LL: ClassifiedPivotPoint[];
    };
  } {
    const highs = candles.map((c) => c.high);
    const lows = candles.map((c) => c.low);

    const higherHigh = Math.max(...highs);
    const lowerLow = Math.min(...lows);

    const pivotPoints = this.findPivotPoints(candles, leftBars, rightBars);
    const classified = this.classifyPivotPoints(pivotPoints);

    const uniqueMap: Record<
      'HH' | 'HL' | 'LH' | 'LL',
      Map<number, ClassifiedPivotPoint>
    > = {
      HH: new Map(),
      HL: new Map(),
      LH: new Map(),
      LL: new Map(),
    };

    for (const cp of classified) {
      const map = uniqueMap[cp.classification];
      if (!map.has(cp.price)) {
        map.set(cp.price, cp);
      }
    }

    const uniqueSets = {
      HH: Array.from(uniqueMap.HH.values()),
      HL: Array.from(uniqueMap.HL.values()),
      LH: Array.from(uniqueMap.LH.values()),
      LL: Array.from(uniqueMap.LL.values()),
    };

    return {
      candles,
      higherHigh,
      lowerLow,
      pivotHighs: uniqueSets.HH,
      pivotLows: uniqueSets.LL,
      higherLows: uniqueSets.HL,
      lowerHighs: uniqueSets.LH,
      uniqueSets,
    };
  }

  public calcUtBotAlerts(
    candles: Candle[],
    options: UtBotOptions = {},
  ): UtAlert[] {
    const { atrPeriod = 10, atrMultiplier = 2 } = options;
    // const { atrPeriod = 10, atrMultiplier = 3 } = options;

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
