import { Injectable } from '@nestjs/common';
import { BinanceService } from 'src/modules/binance/binance.service';
import { Cron, CronExpression } from '@nestjs/schedule';

@Injectable()
export class BinanceJob {
  constructor(private readonly binanceService: BinanceService) {}

  @Cron(CronExpression.EVERY_30_SECONDS, {
    waitForCompletion: true,
  })
  async handleCronExchange() {
    await this.binanceService.exchangeTask();
  }
}
