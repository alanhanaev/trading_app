import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, HydratedDocument } from 'mongoose';

export type CoinMPbmStrategyDocument = HydratedDocument<CoinMPbmStrategy>;

export enum PbmStatus {
  Started = 'STARTED',
  Holding = 'HOLDING',
  Finished = 'FINISHED',
  Error = 'ERROR',
}

const enumPhaseType = [
  'LIMIT',
  'MARKET',
  'STOP',
  'STOP_MARKET',
  'TAKE_PROFIT',
  'TAKE_PROFIT_MARKET',
  'TRAILING_STOP_MARKET',
];

type phaseType =
  | 'LIMIT'
  | 'MARKET'
  | 'STOP'
  | 'STOP_MARKET'
  | 'TAKE_PROFIT'
  | 'TAKE_PROFIT_MARKET'
  | 'TRAILING_STOP_MARKET';

@Schema({ timestamps: true, versionKey: false })
export class CoinMPbmStrategy extends Document {
  @Prop({
    type: String,
    required: true,
    enum: Object.values(PbmStatus).filter((value) => typeof value === 'string'),
  })
  status: PbmStatus;

  @Prop({ type: [String], default: [] })
  errorMessages: string[];

  @Prop({ type: String })
  symbol: string;

  @Prop({ type: String })
  baseAsset: string;

  @Prop({ type: String })
  quoteAsset: string;

  @Prop({ type: Number })
  phase1OrderId: number;

  @Prop({
    type: String,
    enum: enumPhaseType,
  })
  phase1Type: phaseType;

  @Prop({ type: String, enum: ['BUY', 'SELL'] })
  phase1Side: 'BUY' | 'SELL';

  @Prop({ type: String, enum: ['LONG', 'SHORT'] })
  phase1PositionSide: 'LONG' | 'SHORT';

  // When order was executed on the exchange
  @Prop({ type: Number })
  phase1Timestamp: number;

  @Prop({ type: String })
  phase1OrigQty: string; // Count of contracts

  @Prop({ type: String })
  phase1CumBase: string; // Currency amount with commission

  @Prop({ type: Number })
  phase2OrderId: number;

  @Prop({
    type: String,
    enum: enumPhaseType,
  })
  phase2Type: phaseType;

  @Prop({ type: String, enum: ['BUY', 'SELL'] })
  phase2Side: 'BUY' | 'SELL';

  @Prop({ type: String, enum: ['LONG', 'SHORT'] })
  phase2PositionSide: 'LONG' | 'SHORT';

  // When order was executed on the exchange
  @Prop({ type: Number })
  phase2Timestamp: number;

  @Prop({ type: String })
  phase2OrigQty: string; // Count of contracts

  @Prop({ type: String })
  phase2CumBase: string; // Currency amount with commission
}

export const CoinMPbmStrategySchema =
  SchemaFactory.createForClass(CoinMPbmStrategy);
