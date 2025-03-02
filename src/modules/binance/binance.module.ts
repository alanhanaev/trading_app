import { Global, Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { BinanceService } from 'src/modules/binance/binance.service';
import { BinanceJob } from 'src/modules/binance/binance.job';
import { TradeModule } from 'src/modules/trade/trade.module';
import config from 'src/config';

@Global()
@Module({
  imports: [MongooseModule.forRoot(config.mongo.uri), TradeModule],
  controllers: [],
  providers: [BinanceService, BinanceJob],
  exports: [],
})
export class BinanceModule {}
