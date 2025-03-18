import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, HydratedDocument } from 'mongoose';

export type MacdStrategyDocument = HydratedDocument<MacdStrategy>;

export enum MacdStatus {
  Finished = 'FINISHED',
  Error = 'ERROR',
}

export enum OrderType {
  OpenPosition = 'OPEN',
  ClosePosition = 'CLOSE',
}

@Schema({ timestamps: true, versionKey: false })
export class MacdStrategy extends Document {
  @Prop({
    type: String,
    required: true,
    enum: Object.values(OrderType).filter((value) => typeof value === 'string'),
  })
  orderType: OrderType;

  @Prop({
    type: String,
    required: true,
    enum: Object.values(MacdStatus).filter(
      (value) => typeof value === 'string',
    ),
  })
  status: MacdStatus;

  @Prop({ type: [String], default: [] })
  errorMessages: string[];

  @Prop({ type: String })
  symbol: string;

  @Prop({ type: String })
  baseAsset: string;

  @Prop({ type: String })
  quoteAsset: string;

  @Prop({ type: String })
  marginAsset: string;

  @Prop({ type: String, enum: ['BUY', 'SELL'] })
  side: 'BUY' | 'SELL';

  @Prop({ type: String, enum: ['BOTH', 'LONG', 'SHORT'] })
  positionSide: 'BOTH' | 'LONG' | 'SHORT';

  @Prop({ type: Number })
  orderId: number;

  // When order was executed on the exchange
  @Prop({ type: Number })
  updateTime: number;

  @Prop({ type: String })
  executedQty: string;

  @Prop({ type: String })
  avgPrice: string;

  @Prop({ type: String })
  cumQuote: string;
}

export const MacdStrategySchema = SchemaFactory.createForClass(MacdStrategy);
