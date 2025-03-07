import { Injectable } from '@nestjs/common';
import { PmarpBbwpMacdStrategyService } from 'src/modules/strategies/pmarp-bbwp-macd-strategy.service';
import { Cron, CronExpression } from '@nestjs/schedule';

@Injectable()
export class StrategiesTasks {
  constructor(
    private readonly pBMStrategyService: PmarpBbwpMacdStrategyService,
  ) {}

  @Cron(CronExpression.EVERY_30_SECONDS, {
    waitForCompletion: true,
  })
  async handleSpotTasks() {
    await this.pBMStrategyService.strategyTasksChecker();
  }
}
