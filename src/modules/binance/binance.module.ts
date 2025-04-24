import { Global, Module } from '@nestjs/common';
import { BinanceApiService } from 'src/modules/binance/binance-api.service';
import { BinanceSpotService } from 'src/modules/binance/binance-spot.service';
import { BinanceUsdmService } from 'src/modules/binance/binance-usdm.service';
import { BinanceCoinmService } from 'src/modules/binance/binance-coinm.service';

@Global()
@Module({
  imports: [],
  controllers: [],
  providers: [
    BinanceApiService,
    BinanceSpotService,
    BinanceUsdmService,
    BinanceCoinmService,
  ],
  exports: [
    BinanceApiService,
    BinanceSpotService,
    BinanceUsdmService,
    BinanceCoinmService,
  ],
})
export class BinanceModule {}
