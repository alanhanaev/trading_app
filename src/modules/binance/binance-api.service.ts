import { Injectable } from '@nestjs/common';
import Bottleneck from 'bottleneck';
import { MainClient, USDMClient } from 'binance';
import config from 'src/config';

@Injectable()
export class BinanceApiService {
  private binanceClient: MainClient;
  private binanceUSDMClient: USDMClient;
  public limiter: Bottleneck;

  constructor() {
    this.binanceClient = new MainClient({
      api_key: config.binance.apiKey,
      api_secret: config.binance.apiSecret,
    });

    this.limiter = new Bottleneck({
      minTime: 100, // минимальный интервал между запросами (в мс)
      maxConcurrent: 5, // максимум одновременных запросов
    });

    this.binanceUSDMClient = new USDMClient({
      api_key: config.binance.apiKey,
      api_secret: config.binance.apiSecret,
    });
  }

  getClient(): MainClient {
    return this.binanceClient;
  }

  getUSDMClient(): USDMClient {
    return this.binanceUSDMClient;
  }
}
