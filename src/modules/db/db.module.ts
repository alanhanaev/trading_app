import { MongooseModule } from '@nestjs/mongoose';
import { Global, Module } from '@nestjs/common';
import {
  PbmStrategy,
  PbmStrategySchema,
} from 'src/modules/db/schemas/pbm-strategy.schema';
import {
  MacdStrategy,
  MacdStrategySchema,
} from 'src/modules/db/schemas/macd-strategy.schema';
import { PbmStrategyDbService } from 'src/modules/db/pmb-strategy-db.service';
import { MacdStrategyDbService } from 'src/modules/db/macd-strategy-db.service';

@Global()
@Module({
  imports: [
    MongooseModule.forFeature([
      { name: PbmStrategy.name, schema: PbmStrategySchema },
      { name: MacdStrategy.name, schema: MacdStrategySchema },
    ]),
  ],
  controllers: [],
  providers: [PbmStrategyDbService, MacdStrategyDbService],
  exports: [PbmStrategyDbService, MacdStrategyDbService],
})
export class DbModule {}
