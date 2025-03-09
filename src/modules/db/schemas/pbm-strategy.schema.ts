import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, HydratedDocument } from 'mongoose';

export type PbmStrategyDocument = HydratedDocument<PbmStrategy>;

export enum PbmStatus {
  Started = 'STARTED',
  Holding = 'HOLDING',
  Finished = 'FINISHED',
  Error = 'ERROR',
}

const enumPhaseType = [
  'LIMIT',
  'MARKET',
  'STOP_LOSS',
  'STOP_LOSS_LIMIT',
  'TAKE_PROFIT',
  'TAKE_PROFIT_LIMIT',
  'LIMIT_MAKER',
];

type phaseType =
  | 'LIMIT'
  | 'MARKET'
  | 'STOP_LOSS'
  | 'STOP_LOSS_LIMIT'
  | 'TAKE_PROFIT'
  | 'TAKE_PROFIT_LIMIT'
  | 'LIMIT_MAKER';

@Schema({ timestamps: true, versionKey: false })
export class PbmStrategy extends Document {
  @Prop({
    type: String,
    required: true,
    enum: Object.values(PbmStatus).filter((value) => typeof value === 'string'),
  })
  status: PbmStatus;

  @Prop({ type: [String], default: [] })
  errorMessages: string[];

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

  // When order was executed on the exchange
  @Prop({ type: Number })
  phase1WorkingTime: number;

  @Prop({ type: String, enum: ['BUY', 'SELL'] })
  phase1Side: 'BUY' | 'SELL';

  @Prop({ type: String })
  phase1OrigBaseAssetAmount: string;

  @Prop({ type: String })
  phase1OrigQuoteAssetAmount: string;

  // Only for "BUY" side, commission has been already decreased from this value
  @Prop({ type: String })
  phase1ReceivedBaseAmount: string;

  // Only for "SELL" side, commission has been already decreased from this value
  @Prop({ type: String })
  phase1ReceivedQuoteAmount: string;

  @Prop({ type: Number })
  phase2OrderId: number;

  @Prop({
    type: String,
    enum: enumPhaseType,
  })
  phase2Type: phaseType;

  @Prop({ type: Number })
  phase2WorkingTime: number;

  @Prop({ type: String, enum: ['BUY', 'SELL'] })
  phase2Side: 'BUY' | 'SELL';

  @Prop({ type: String })
  phase2OrigBaseAssetAmount: string;

  @Prop({ type: String })
  phase2OrigQuoteAssetAmount: string;

  // Only for "BUY" side, commission has been already decreased from this value
  @Prop({ type: String })
  phase2ReceivedBaseAmount: string;

  // Only for "SELL" side, commission has been already decreased from this value
  @Prop({ type: String })
  phase2ReceivedQuoteAmount: string;
}

export const PbmStrategySchema = SchemaFactory.createForClass(PbmStrategy);
