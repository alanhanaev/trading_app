export type Candle = {
  // Позиционные поля из массива getKlines:
  startTime: number; // [0] Open time, (startTime)
  open: number; // [1] Open, (open)
  high: number; // [2] High, (high)
  low: number; // [3] Low, (low)
  close: number; // [4] Close, (close)
  volume: number; // [5] Volume, (volume)
  endTime: number; // [6] Close time, (endTime)
  quoteVolume: number; // [7] Quote asset volume, (quoteVolume)
  trades: number; // [8] Number of trades, (trades)
  volumeActive: number; // [9] Taker buy base asset volume, (volumeActive)
  quoteVolumeActive: number; // [10] Taker buy quote asset volume, (quoteVolumeActive)
  ignored: number; // [11] Ignore, (ignored)
};
