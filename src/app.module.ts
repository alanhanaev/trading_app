import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { ServeStaticModule } from '@nestjs/serve-static';
import { ScheduleModule } from '@nestjs/schedule';
import { BinanceModule } from 'src/modules/binance/binance.module';
import { DbModule } from 'src/modules/db/db.module';
import { StrategiesModule } from 'src/modules/strategies/strategies.module';
import { StrategiesUsdmModule } from 'src/modules/strategies-usdm/strategies-usdm.module';
import { HealthModule } from 'src/modules/health/health.module';
import { TelegramModule } from 'src/modules/telegram/telegram.module';
import { join } from 'path';
import config from 'src/config';

console.log('__dirname', __dirname);

@Module({
  imports: [
    ...(config.env !== 'production'
      ? [
          ServeStaticModule.forRoot({
            rootPath: join(__dirname, '..', 'public'),
            exclude: ['/api*'],
          }),
        ]
      : []),
    ScheduleModule.forRoot(),
    MongooseModule.forRoot(config.mongo.uri),
    HealthModule,
    BinanceModule,
    DbModule,
    StrategiesModule,
    StrategiesUsdmModule,
    TelegramModule,
  ],
  controllers: [],
  providers: [],
})
export class AppModule {}
