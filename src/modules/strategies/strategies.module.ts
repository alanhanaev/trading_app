import { Global, Module } from '@nestjs/common';
import { SpotPbmStrategyService } from 'src/modules/strategies/services/spot-pbm-strategy.service';
import { UsdmMacdStrategyService } from 'src/modules/strategies/services/usdm-macd-strategy.service';
import { TrendLinesStrategyService } from 'src/modules/strategies/services/trend-lines-strategy.service';
import { CoinMPbmStrategyService } from 'src/modules/strategies/services/coinm-pbm-strategy.service';
import { UsdmCrossBbStrategyService } from 'src/modules/strategies/services/usdm-cross-bb-strategy.service';
import { HhllStrategyService } from 'src/modules/strategies/services/hhll-strategy.service';
import { TrendLinesStrategyController } from 'src/modules/strategies/controllers/trend-lines-strategy.controller';
import { StrategiesTasks } from 'src/modules/strategies/strategies.tasks';
import { CommonCalcService } from 'src/modules/strategies/services/common-calc.service';
import { DbModule } from 'src/modules/db/db.module';
import { BinanceModule } from 'src/modules/binance/binance.module';
import { TelegramModule } from 'src/modules/telegram/telegram.module';

@Global()
@Module({
  imports: [DbModule, BinanceModule, TelegramModule],
  controllers: [TrendLinesStrategyController],
  providers: [
    SpotPbmStrategyService,
    UsdmMacdStrategyService,
    StrategiesTasks,
    CommonCalcService,
    TrendLinesStrategyService,
    CoinMPbmStrategyService,
    UsdmCrossBbStrategyService,
    HhllStrategyService,
  ],
  exports: [],
})
export class StrategiesModule {}
