import { Global, Module } from '@nestjs/common';
import { PbmSpotStrategyService } from 'src/modules/strategies/pbm-spot-strategy.service';
import { MacdFeaturesStrategyService } from 'src/modules/strategies/macd-features-strategy.service';
import { StrategiesTasks } from 'src/modules/strategies/strategies.tasks';
import { CommonCalcService } from 'src/modules/strategies/common-calc.service';
import { DbModule } from 'src/modules/db/db.module';
import { BinanceModule } from 'src/modules/binance/binance.module';
import { TelegramModule } from 'src/modules/telegram/telegram.module';

@Global()
@Module({
  imports: [DbModule, BinanceModule, TelegramModule],
  controllers: [],
  providers: [
    PbmSpotStrategyService,
    MacdFeaturesStrategyService,
    StrategiesTasks,
    CommonCalcService,
  ],
  exports: [],
})
export class StrategiesModule {}
