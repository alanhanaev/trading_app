import { Injectable } from '@nestjs/common';
import Bottleneck from 'bottleneck';
import { MainClient, USDMClient, CoinMClient } from 'binance';
import config from 'src/config';

@Injectable()
export class BinanceApiService {
  private binanceClient: MainClient;
  private binanceUSDMClient: USDMClient;
  private binanceCoinMClient: CoinMClient;
  public limiter: Bottleneck;

  constructor() {
    this.limiter = new Bottleneck({
      minTime: 100, // минимальный интервал между запросами (в мс)
      maxConcurrent: 5, // максимум одновременных запросов
    });

    this.binanceClient = new MainClient({
      api_key: config.binance.apiKey,
      api_secret: config.binance.apiSecret,
    });

    this.binanceUSDMClient = new USDMClient({
      api_key: config.binance.apiKey,
      api_secret: config.binance.apiSecret,
    });

    this.binanceCoinMClient = new CoinMClient({
      api_key: config.binance.apiKey2,
      api_secret: config.binance.apiSecret2,
    });
  }

  getClient(): MainClient {
    return this.binanceClient;
  }

  getUSDMClient(): USDMClient {
    return this.binanceUSDMClient;
  }

  getCoinMClient(): CoinMClient {
    return this.binanceCoinMClient;
  }
}
