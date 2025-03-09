import { Module } from '@nestjs/common';
import { TerminusModule } from '@nestjs/terminus';
import { HealthController } from './health.controller';

@Module({
  // eslint-disable-next-line
  imports: [TerminusModule],
  controllers: [HealthController],
})
export class HealthModule {}
