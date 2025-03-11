import { Injectable, Logger } from '@nestjs/common';
import { PmarpBbwpMacdStrategyService } from 'src/modules/strategies/pmarp-bbwp-macd-strategy.service';
import { Cron } from '@nestjs/schedule';

@Injectable()
export class StrategiesTasks {
  private readonly logger = new Logger(StrategiesTasks.name);
  constructor(
    private readonly pBMStrategyService: PmarpBbwpMacdStrategyService,
  ) {}

  // Every 15 minutes
  @Cron('0 5-59/15 * * * *', {
    waitForCompletion: true,
  })
  async handleSpotTasks() {
    this.logger.log('StrategyTasksChecker was started');
    await this.pBMStrategyService.strategyTasksChecker();
  }
}
