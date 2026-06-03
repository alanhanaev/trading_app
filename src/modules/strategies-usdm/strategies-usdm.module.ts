import { Global, Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { HhllUtStrategyService } from 'src/modules/strategies-usdm/services/hhll-ut-strategy.service';
import { DbModule } from 'src/modules/db/db.module';
import { BinanceModule } from 'src/modules/binance/binance.module';
import { TelegramModule } from 'src/modules/telegram/telegram.module';
import { CandleCacheService } from 'src/modules/strategies-usdm/services/candle-cache.service';
import { HhllUtStrategyDbService } from 'src/modules/strategies-usdm/db/services/hhll-ut-strategy-db.service';
import {
  HhllUtStrategy,
  HhllUtStrategySchema,
} from 'src/modules/strategies-usdm/db/schemas/hhll-ut-strategy.schema';

@Global()
@Module({
  imports: [
    DbModule,
    BinanceModule,
    TelegramModule,
    MongooseModule.forFeature([
      { name: HhllUtStrategy.name, schema: HhllUtStrategySchema },
    ]),
  ],
  controllers: [],
  providers: [
    CandleCacheService,
    HhllUtStrategyService,
    HhllUtStrategyDbService,
  ],
  exports: [HhllUtStrategyDbService],
})
export class StrategiesUsdmModule {}
