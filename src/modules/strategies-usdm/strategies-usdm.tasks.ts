import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import config from 'src/config';

@Injectable()
export class StrategiesUsdmTasks {
  private readonly logger = new Logger(StrategiesUsdmTasks.name);

  constructor() {}
  // -------------- UsdM Futures -------------
}
