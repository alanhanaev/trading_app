import { MongooseModule } from '@nestjs/mongoose';
import { Global, Module } from '@nestjs/common';
import {
  PbmStrategy,
  PbmStrategySchema,
} from 'src/modules/db/schemas/pbm-strategy.schema';
import { PbmStrategyDbService } from 'src/modules/db/pmb-strategy-db.service';

@Global()
@Module({
  imports: [
    MongooseModule.forFeature([
      { name: PbmStrategy.name, schema: PbmStrategySchema },
    ]),
  ],
  controllers: [],
  providers: [PbmStrategyDbService],
  exports: [PbmStrategyDbService],
})
export class DbModule {}
