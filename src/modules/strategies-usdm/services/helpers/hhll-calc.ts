import {
  Candle,
  HhllPivotPoint,
  HhllClassifiedPivotPoint,
} from 'src/modules/strategies-usdm/types';

export class CalcHhll {
  static findPivotPoints(
    candles: Candle[],
    leftBars: number,
    rightBars: number,
  ): HhllPivotPoint[] {
    const result: HhllPivotPoint[] = [];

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

  static classifyPivotPoints(
    pivots: HhllPivotPoint[],
  ): HhllClassifiedPivotPoint[] {
    const result: HhllClassifiedPivotPoint[] = [];

    let lastHigh: HhllPivotPoint | null = null;
    let lastLow: HhllPivotPoint | null = null;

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

  static calcHhLl(
    candles: Candle[],
    leftBars: number,
    rightBars: number,
  ): {
    candles: Candle[];
    higherHigh: number;
    lowerLow: number;
    pivotHighs: HhllClassifiedPivotPoint[];
    pivotLows: HhllClassifiedPivotPoint[];
    higherLows: HhllClassifiedPivotPoint[];
    lowerHighs: HhllClassifiedPivotPoint[];
    uniqueSets: {
      HH: HhllClassifiedPivotPoint[];
      HL: HhllClassifiedPivotPoint[];
      LH: HhllClassifiedPivotPoint[];
      LL: HhllClassifiedPivotPoint[];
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
      Map<number, HhllClassifiedPivotPoint>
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
}
