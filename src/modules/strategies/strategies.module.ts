import { Global, Module } from '@nestjs/common';
import { PbmSpotStrategyService } from 'src/modules/strategies/pbm-spot-strategy.service';
import { PbmFeaturesStrategyService } from 'src/modules/strategies/pbm-features-strategy.service';
import { StrategiesTasks } from 'src/modules/strategies/strategies.tasks';
import { DbModule } from 'src/modules/db/db.module';
import { BinanceModule } from 'src/modules/binance/binance.module';
import { TelegramModule } from 'src/modules/telegram/telegram.module';

@Global()
@Module({
  imports: [DbModule, BinanceModule, TelegramModule],
  controllers: [],
  providers: [
    PbmSpotStrategyService,
    PbmFeaturesStrategyService,
    StrategiesTasks,
  ],
  exports: [],
})
export class StrategiesModule {}
