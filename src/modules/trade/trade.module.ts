import { MongooseModule } from '@nestjs/mongoose';
import { Global, Module } from '@nestjs/common';
import { Trade, TradeSchema } from 'src/modules/trade/schemas/trade.schema';
import { TradeService } from 'src/modules/trade/trade.service';

@Global()
@Module({
  imports: [
    MongooseModule.forFeature([{ name: Trade.name, schema: TradeSchema }]),
  ],
  controllers: [],
  providers: [TradeService],
  exports: [TradeService],
})
export class TradeModule {}
