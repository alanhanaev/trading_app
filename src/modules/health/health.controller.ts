import { Controller, Get } from '@nestjs/common';
import {
  HealthCheckService,
  HealthCheck,
  MongooseHealthIndicator,
} from '@nestjs/terminus';

@Controller('health-check')
export class HealthController {
  constructor(
    private readonly health: HealthCheckService,
    private readonly mongo: MongooseHealthIndicator,
  ) {}

  @Get()
  // eslint-disable-next-line
  @HealthCheck()
  public check() {
    // eslint-disable-next-line
    return this.health.check([() => this.mongo.pingCheck('mongo')]);
  }

  @Get('hello')
  public hello(): string {
    return 'Hello';
  }
}
