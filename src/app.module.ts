import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { ScheduleModule } from '@nestjs/schedule';
import { BinanceModule } from 'src/modules/binance/binance.module';
import { DbModule } from 'src/modules/db/db.module';
import { StrategiesModule } from 'src/modules/strategies/strategies.module';
import config from 'src/config';

@Module({
  imports: [
    ScheduleModule.forRoot(),
    MongooseModule.forRoot(config.mongo.uri),
    BinanceModule,
    DbModule,
    StrategiesModule,
  ],
  controllers: [],
  providers: [],
})
export class AppModule {}
