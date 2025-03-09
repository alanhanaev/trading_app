import { Global, Module } from '@nestjs/common';
import { BinanceApiService } from 'src/modules/binance/binance-api.service';
import { BinanceSpotService } from 'src/modules/binance/binance-spot.service';
import { BinanceFeaturesService } from 'src/modules/binance/binance-features.service';

@Global()
@Module({
  imports: [],
  controllers: [],
  providers: [BinanceApiService, BinanceSpotService, BinanceFeaturesService],
  exports: [BinanceSpotService, BinanceFeaturesService],
})
export class BinanceModule {}
