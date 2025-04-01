import { Global, Module } from '@nestjs/common';
import { BinanceApiService } from 'src/modules/binance/binance-api.service';
import { BinanceSpotService } from 'src/modules/binance/binance-spot.service';
import { BinanceFeaturesService } from 'src/modules/binance/binance-features.service';
import { BinanceFeaturesCoinMService } from 'src/modules/binance/binance-features-coinm.service';

@Global()
@Module({
  imports: [],
  controllers: [],
  providers: [
    BinanceApiService,
    BinanceSpotService,
    BinanceFeaturesService,
    BinanceFeaturesCoinMService,
  ],
  exports: [
    BinanceSpotService,
    BinanceFeaturesService,
    BinanceFeaturesCoinMService,
  ],
})
export class BinanceModule {}
