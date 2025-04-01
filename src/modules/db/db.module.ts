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
import {
  CoinMPbmStrategy,
  CoinMPbmStrategySchema,
} from 'src/modules/db/schemas/coinm-pbm-strategy.schema';
import { PbmStrategyDbService } from 'src/modules/db/pmb-strategy-db.service';
import { MacdStrategyDbService } from 'src/modules/db/macd-strategy-db.service';
import { CoinMPbmStrategyDbService } from 'src/modules/db/coinm-pbm-strategy-db.service';

@Global()
@Module({
  imports: [
    MongooseModule.forFeature([
      { name: PbmStrategy.name, schema: PbmStrategySchema },
      { name: MacdStrategy.name, schema: MacdStrategySchema },
      { name: CoinMPbmStrategy.name, schema: CoinMPbmStrategySchema },
    ]),
  ],
  controllers: [],
  providers: [
    PbmStrategyDbService,
    MacdStrategyDbService,
    CoinMPbmStrategyDbService,
  ],
  exports: [
    PbmStrategyDbService,
    MacdStrategyDbService,
    CoinMPbmStrategyDbService,
  ],
})
export class DbModule {}
