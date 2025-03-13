import { Injectable, Logger } from '@nestjs/common';
import { PmarpBbwpMacdStrategyService } from 'src/modules/strategies/pmarp-bbwp-macd-strategy.service';
import { Cron } from '@nestjs/schedule';

@Injectable()
export class StrategiesTasks {
  private readonly logger = new Logger(StrategiesTasks.name);
  constructor(
    private readonly pBMStrategyService: PmarpBbwpMacdStrategyService,
  ) {}

  // Every 15 minutes, starting from 5th minute
  @Cron('0 5-59/15 * * * *', {
    waitForCompletion: true,
  })
  async handleSpotTasksPhase1() {
    this.logger.log('Checking Tasks For Phase 1');
    await this.pBMStrategyService.checkTasksForPhase1();
  }

  // Every 2 minutes
  @Cron('0 */2 * * * *', {
    waitForCompletion: true,
  })
  async handleSpotTasksPhase2() {
    this.logger.log('Checking Tasks For Phase 2');
    await this.pBMStrategyService.checkTasksForPhase2();
  }
}
