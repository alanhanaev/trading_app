import { Injectable, Logger } from '@nestjs/common';
import { KlineInterval } from 'binance/lib/types/shared';
import { Candle } from 'src/modules/strategies-usdm/types';

interface CacheRecord {
  intervalMs: number;
  candles: Candle[]; // last element may be partial
}

@Injectable()
export class CandleCacheService {
  private readonly logger = new Logger(CandleCacheService.name);
  private readonly store = new Map<string, CacheRecord>();

  /**
   * Initialise cache for key (symbol_interval) with initial candles.
   */
  init(
    key: string,
    interval: KlineInterval,
    initial: Candle[],
    maxClosed = 400,
  ) {
    const intervalMs = this.intervalToMs(interval);
    const candles = initial.slice(-(maxClosed + 1));
    this.store.set(key, { intervalMs, candles });
  }

  has(key: string): boolean {
    return this.store.has(key);
  }

  /** return closed+partial list */
  get(key: string): Candle[] {
    return this.store.get(key)?.candles ?? [];
  }

  /** Replace / add the *partial* candle (isFinal === false) */
  updatePartial(key: string, candle: Candle) {
    const rec = this.store.get(key);
    if (!rec) return;
    const arr = rec.candles;
    const last = arr[arr.length - 1];
    if (!last || last.time !== candle.time) arr.push(candle);
    else arr[arr.length - 1] = candle;
  }

  /** push closed candle; ensures sequential order & length */
  pushClosed(key: string, candle: Candle, maxClosed = 400) {
    const rec = this.store.get(key);
    if (!rec) return;
    const { intervalMs } = rec;
    const arr = rec.candles;
    const prevClosed = arr[arr.length - 2];
    if (prevClosed && candle.time !== prevClosed.time + intervalMs / 1000) {
      this.logger.warn(
        `Gap detected for ${key}. Expected ${prevClosed.time + intervalMs / 1000} got ${candle.time}`,
      );
      return;
    }
    // replace existing partial element with closed candle
    if (arr.length) arr[arr.length - 1] = candle;
    arr.push({ ...candle }); // placeholder for next partial
    // keep size
    while (arr.length > maxClosed + 1) arr.shift();
  }

  private intervalToMs(i: KlineInterval): number {
    const map: Record<string, number> = {
      '1s': 1000,
      '1m': 60_000,
      '3m': 180_000,
      '5m': 300_000,
      '15m': 900_000,
      '30m': 1_800_000,
      '1h': 3_600_000,
      '2h': 7_200_000,
      '4h': 14_400_000,
      '6h': 21_600_000,
      '8h': 28_800_000,
      '12h': 43_200_000,
      '1d': 86_400_000,
      '3d': 259_200_000,
      '1w': 604_800_000,
      '1M': 2_592_000_000,
    };
    return map[i] ?? 900_000;
  }
}
