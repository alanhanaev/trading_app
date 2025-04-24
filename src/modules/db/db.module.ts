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
import {
  UsdMCrossBBStrategy,
  UsdMCrossBBStrategySchema,
} from 'src/modules/db/schemas/usdm-cross-bb-strategy.schema';
import { PbmStrategyDbService } from 'src/modules/db/services/pmb-strategy-db.service';
import { MacdStrategyDbService } from 'src/modules/db/services/macd-strategy-db.service';
import { CoinMPbmStrategyDbService } from 'src/modules/db/services/coinm-pbm-strategy-db.service';
import { UsdmCrossBbStrategyDbService } from 'src/modules/db/services/usdm-cross-bb-strategy-db.service';

@Global()
@Module({
  imports: [
    MongooseModule.forFeature([
      { name: PbmStrategy.name, schema: PbmStrategySchema },
      { name: MacdStrategy.name, schema: MacdStrategySchema },
      { name: CoinMPbmStrategy.name, schema: CoinMPbmStrategySchema },
      { name: UsdMCrossBBStrategy.name, schema: UsdMCrossBBStrategySchema },
    ]),
  ],
  controllers: [],
  providers: [
    PbmStrategyDbService,
    MacdStrategyDbService,
    CoinMPbmStrategyDbService,
    UsdmCrossBbStrategyDbService,
  ],
  exports: [
    PbmStrategyDbService,
    MacdStrategyDbService,
    CoinMPbmStrategyDbService,
    UsdmCrossBbStrategyDbService,
  ],
})
export class DbModule {}
