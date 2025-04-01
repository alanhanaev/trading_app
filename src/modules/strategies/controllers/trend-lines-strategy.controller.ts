import { Controller, Get } from '@nestjs/common';
import { TrendLinesStrategyService } from '../services/trend-lines-strategy.service';

@Controller('api/chart-data')
export class TrendLinesStrategyController {
  constructor(private readonly tradingService: TrendLinesStrategyService) {}

  @Get()
  async getChartData(): Promise<any> {
    return await this.tradingService.getChartData();
  }
}
