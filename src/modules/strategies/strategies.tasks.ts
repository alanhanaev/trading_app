import { Injectable, Logger } from '@nestjs/common';
import { SpotPbmStrategyService } from 'src/modules/strategies/services/spot-pbm-strategy.service';
import { UsdmMacdStrategyService } from 'src/modules/strategies/services/usdm-macd-strategy.service';
import { CoinMPbmStrategyService } from 'src/modules/strategies/services/coinm-pbm-strategy.service';
import { Cron, CronExpression } from '@nestjs/schedule';
import config from 'src/config';

@Injectable()
export class StrategiesTasks {
  private readonly logger = new Logger(StrategiesTasks.name);

  constructor(
    private readonly spotPbmStrategy: SpotPbmStrategyService,
    private readonly usdmMacdStrategy: UsdmMacdStrategyService,
    private readonly coinMPbmStrategy: CoinMPbmStrategyService,
  ) {}

  // -------------- Spot -------------
  // // Every 15 minutes, starting from 5th minute
  // @Cron('0 5-59/15 * * * *', {
  //   waitForCompletion: true,
  // })
  // async spotPbmTasksPhase1() {
  //   if (config.env !== 'production') return;
  //   this.logger.log('Spot - Checking Tasks For Phase 1');
  //   await this.spotPbmStrategy.checkTasksForPhase1();
  // }
  //
  // // Every 2 minutes
  // @Cron('0 */2 * * * *', {
  //   waitForCompletion: true,
  // })
  // async spotPbmTasksPhase2() {
  //   if (config.env !== 'production') return;
  //   this.logger.log('Spot - Checking Tasks For Phase 2');
  //   await this.spotPbmStrategy.checkTasksForPhase2();
  // }

  // -------------- UsdM Futures -------------
  // Every 4 hours, starting from 10th minute
  @Cron('0 10 */4 * * *', {
    waitForCompletion: true,
  })
  async usdMMacdTasks() {
    if (config.env !== 'production') return;
    this.logger.log('UsdM Futures - Checking Tasks');
    await this.usdmMacdStrategy.checkTasks();
  }

  // -------------- CoinM Futures -------------
  // Every 15 minutes, starting from 8th minute
  @Cron('0 8-59/15 * * * *', {
    waitForCompletion: true,
  })
  async coinMPbmTasksPhase1() {
    if (config.env !== 'production') return;
    this.logger.log('CoinM Futures - Checking Tasks For Phase 1');
    await this.coinMPbmStrategy.checkTasksForPhase1();
  }

  // Every 2 minutes
  @Cron('0 */2 * * * *', {
    waitForCompletion: true,
  })
  async coinMPbmTasksPhase2() {
    if (config.env !== 'production') return;
    this.logger.log('CoinM Futures - Checking Tasks For Phase 2');
    await this.coinMPbmStrategy.checkTasksForPhase2();
  }

  // @Cron('*/15 * * * * *', {
  //   waitForCompletion: true,
  // })
  // async coinMTestTasks() {
  //   this.logger.log('Futures CoinM - Checking Tasks');
  //   await this.coinMPbmStrategy.testRun();
  // }
}
