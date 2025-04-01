import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { BinanceSpotService } from 'src/modules/binance/binance-spot.service';
import { Kline } from 'binance';
import config from 'src/config';
import { openBrowser } from '../../../helpers/open-url';

interface Candle {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
}

@Injectable()
export class TrendLinesStrategyService implements OnModuleInit {
  private readonly logger = new Logger(TrendLinesStrategyService.name);

  constructor(private binanceService: BinanceSpotService) {}

  async getChartData() {
    const klines: Kline[] = await this.binanceService.getKlines(
      'BTCUSDT',
      '1h',
    );

    // Приводим данные к нужному виду (числовые значения) и создаем массив свечей
    const candles: Candle[] = klines.map((k: Kline) => ({
      time: Math.floor(k[0] / 1000),
      open: parseFloat(k[1].toString()),
      high: parseFloat(k[2].toString()),
      low: parseFloat(k[3].toString()),
      close: parseFloat(k[4].toString()),
    }));

    return {
      candles,
      supportLine: { time: 111, value: 1111 },
      resistanceLine: { time: 111, value: 1111 },
    };
  }

  onModuleInit() {
    if (config.env !== 'production') {
      // openBrowser(`http://localhost:${config.http.port}`);
    }
  }
}
