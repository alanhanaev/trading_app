import { Injectable } from '@nestjs/common';
import { MainClient, USDMClient } from 'binance';
import config from 'src/config';

@Injectable()
export class BinanceApiService {
  private binanceClient: MainClient;
  private binanceUSDMClient: USDMClient;
  constructor() {
    this.binanceClient = new MainClient({
      api_key: config.binance.apiKey,
      api_secret: config.binance.apiSecret,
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
