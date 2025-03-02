import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { ScheduleModule } from '@nestjs/schedule';
import { BinanceModule } from 'src/modules/binance/binance.module';
import { TradeModule } from 'src/modules/trade/trade.module';
import config from 'src/config';

@Module({
  imports: [
    ScheduleModule.forRoot(),
    MongooseModule.forRoot(config.mongo.uri),
    BinanceModule,
    TradeModule,
  ],
  controllers: [],
  providers: [],
})
export class AppModule {}
