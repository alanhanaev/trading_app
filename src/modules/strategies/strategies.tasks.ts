import { Injectable } from '@nestjs/common';
import { PmarpBbwpMacdStrategyService } from 'src/modules/strategies/pmarp-bbwp-macd-strategy.service';
import { Cron } from '@nestjs/schedule';

@Injectable()
export class StrategiesTasks {
  constructor(
    private readonly pBMStrategyService: PmarpBbwpMacdStrategyService
  ) {}

  // Every 15 minutes
  @Cron('0 */15 * * * *', {
    waitForCompletion: true,
  })
  async handleSpotTasks() {
    await this.pBMStrategyService.strategyTasksChecker();
  }
}
