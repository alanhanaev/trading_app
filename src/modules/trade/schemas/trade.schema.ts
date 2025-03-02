import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, HydratedDocument } from 'mongoose';

export type TradeDocument = HydratedDocument<Trade>;

@Schema({ timestamps: true, versionKey: false })
export class Trade extends Document {
  @Prop({ type: Number, required: true })
  orderId: number;

  @Prop({ type: String })
  status: string;

  @Prop({ type: String, enum: ['SELL', 'BUY'] })
  side: 'SELL' | 'BUY';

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
}

export const TradeSchema = SchemaFactory.createForClass(Trade);
