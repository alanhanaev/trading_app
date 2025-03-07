import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, HydratedDocument } from 'mongoose';

export type PbmStrategyDocument = HydratedDocument<PbmStrategy>;

export enum PbmStatus {
  Started = 'STARTED',
  Holding = 'HOLDING',
  Sold = 'SOLD',
  Error = 'ERROR',
}

@Schema({ timestamps: true, versionKey: false })
export class PbmStrategy extends Document {
  @Prop({ type: Number })
  orderId: number;

  @Prop({
    type: String,
    required: true,
    enum: Object.values(PbmStatus).filter((value) => typeof value === 'string'),
  })
  status: PbmStatus;

  @Prop({
    type: String,
    enum: [
      'LIMIT',
      'MARKET',
      'STOP_LOSS',
      'STOP_LOSS_LIMIT',
      'TAKE_PROFIT',
      'TAKE_PROFIT_LIMIT',
      'LIMIT_MAKER',
    ],
  })
  type:
    | 'LIMIT'
    | 'MARKET'
    | 'STOP_LOSS'
    | 'STOP_LOSS_LIMIT'
    | 'TAKE_PROFIT'
    | 'TAKE_PROFIT_LIMIT'
    | 'LIMIT_MAKER';

  @Prop({ type: String })
  baseAsset: string;

  @Prop({ type: String })
  quoteAsset: string;

  @Prop({ type: String, enum: ['BUY', 'SELL'] })
  side: 'BUY' | 'SELL';

  // The initial quantity of the base asset (baseAsset) specified in the order.
  // In BUY – the amount planned to be purchased.
  // In SELL – the amount planned to be sold.
  @Prop({ type: String })
  origQty: string;

  // The initial amount in the quote asset (quoteAsset) that was intended to be spent (only for BUY orders).
  // In BUY – the amount in quoteAsset allocated for purchasing the base asset.
  // In SELL – always 0.00000000, because the final amount in quoteAsset is determined dynamically.
  @Prop({ type: String })
  origQuoteOrderQty: string;

  // The actual executed quantity of the base asset (baseAsset).
  // Matches origQty if the order is fully filled.
  @Prop({ type: String })
  executedQty: string;

  // The total amount in the quote asset (quoteAsset) that was actually spent (BUY) or received (SELL) after order execution.
  // In BUY – the actual spent amount in quoteAsset.
  // In SELL – the actual received amount in quoteAsset, already after the commission has been deducted.
  @Prop({ type: String })
  cummulativeQuoteQty: string;
}

export const PbmStrategySchema = SchemaFactory.createForClass(PbmStrategy);
