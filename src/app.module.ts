import { Module, Logger } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { ScheduleModule } from '@nestjs/schedule';
import { BinanceModule } from 'src/modules/binance/binance.module';
import { DbModule } from 'src/modules/db/db.module';
import { StrategiesModule } from 'src/modules/strategies/strategies.module';
import { HealthModule } from 'src/modules/health/health.module';
import { TelegramModule } from 'src/modules/telegram/telegram.module';
import config from 'src/config';

Logger.overrideLogger(['log', 'error', 'warn', 'debug', 'verbose']);

const logger = new Logger('Bootstrap');

logger.log('config', config);

@Module({
  imports: [
    ScheduleModule.forRoot(),
    MongooseModule.forRoot(config.mongo.uri),
    HealthModule,
    BinanceModule,
    DbModule,
    StrategiesModule,
    TelegramModule,
  ],
  controllers: [],
  providers: [],
})
export class AppModule {}
