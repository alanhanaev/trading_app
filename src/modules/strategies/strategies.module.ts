import { Global, Module } from '@nestjs/common';
import { PmarpBbwpMacdStrategyService } from 'src/modules/strategies/pmarp-bbwp-macd-strategy.service';
import { StrategiesTasks } from 'src/modules/strategies/strategies.tasks';
import { DbModule } from 'src/modules/db/db.module';
import { BinanceModule } from 'src/modules/binance/binance.module';

@Global()
@Module({
  imports: [DbModule, BinanceModule],
  controllers: [],
  providers: [PmarpBbwpMacdStrategyService, StrategiesTasks],
  exports: [],
})
export class StrategiesModule {}
