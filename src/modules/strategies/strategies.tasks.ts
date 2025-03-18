import { Injectable, Logger } from '@nestjs/common';
import { PbmSpotStrategyService } from 'src/modules/strategies/pbm-spot-strategy.service';
import { MacdFeaturesStrategyService } from 'src/modules/strategies/macd-features-strategy.service';
import { Cron, CronExpression } from '@nestjs/schedule';
import config from 'src/config';

@Injectable()
export class StrategiesTasks {
  private readonly logger = new Logger(StrategiesTasks.name);

  constructor(
    private readonly pbmStrategyService: PbmSpotStrategyService,
    private readonly pbmFeaturesStrategyService: MacdFeaturesStrategyService,
  ) {}

  // Every 15 minutes, starting from 5th minute
  @Cron('0 5-59/15 * * * *', {
    waitForCompletion: true,
  })
  async handleSpotTasksPhase1() {
    if (config.env !== 'production') return;
    this.logger.log('Spot - Checking Tasks For Phase 1');
    await this.pbmStrategyService.checkTasksForPhase1();
  }

  // Every 2 minutes
  @Cron('0 */2 * * * *', {
    waitForCompletion: true,
  })
  async handleSpotTasksPhase2() {
    if (config.env !== 'production') return;
    this.logger.log('Spot - Checking Tasks For Phase 2');
    await this.pbmStrategyService.checkTasksForPhase2();
  }

  // Every 15 minutes, starting from 10th minute
  @Cron('0 10-59/15 * * * *', {
    waitForCompletion: true,
  })
  async handleFuturesTasks() {
    if (config.env !== 'production') return;
    this.logger.log('Futures - Checking Tasks');
    await this.pbmFeaturesStrategyService.checkTasks();
  }
}
