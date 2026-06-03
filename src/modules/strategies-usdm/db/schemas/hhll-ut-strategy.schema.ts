import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, HydratedDocument, Schema as MongooseSchema } from 'mongoose';
import { HhllUtStatus } from 'src/modules/strategies-usdm/types';
import { enumCoinMOrderType, coinMOrderType } from 'src/types/order-types';

export type HhllStrategyDocument = HydratedDocument<HhllUtStrategy>;

@Schema({ timestamps: true, versionKey: false })
export class HhllUtStrategy extends Document {
  @Prop({
    type: String,
    required: true,
    enum: Object.values(HhllUtStatus).filter((v) => typeof v === 'string'),
  })
  status: HhllUtStatus;

  @Prop({ type: [String], default: [] })
  errorMessages: string[];

  @Prop({ type: String })
  symbol: string;

  @Prop({ type: String })
  baseAsset: string;

  @Prop({ type: String })
  quoteAsset: string;

  @Prop({ type: String })
  slPriceCalculated: string;

  @Prop({ type: String })
  tpPriceCalculated: string;

  // ---- Open position order params ------

  @Prop({ type: Number })
  phase1OrderId: number;

  @Prop({ type: String })
  phase1ClientOrderId: string;

  @Prop({
    type: String,
    enum: enumCoinMOrderType,
  })
  phase1Type: coinMOrderType;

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
  phase1ExecutedQty: string;

  @Prop({ type: Number })
  phase1AvgPrice: number;

  @Prop({ type: MongooseSchema.Types.Mixed, default: {} })
  phase1OrderInfo: any; // Custom field

  // ---- Take profit order params ------

  @Prop({ type: Number })
  tpOrderId: number;

  @Prop({
    type: String,
    enum: enumCoinMOrderType,
  })
  tpType: coinMOrderType;

  @Prop({ type: String, enum: ['BUY', 'SELL'] })
  tpSide: 'BUY' | 'SELL';

  @Prop({ type: String, enum: ['LONG', 'SHORT'] })
  tpPositionSide: 'LONG' | 'SHORT';

  // When order was executed on the exchange
  @Prop({ type: Number })
  tpTimestamp: number;

  @Prop({ type: String })
  tpOrigQty: string; // Count of contracts

  @Prop({ type: Number })
  tpAvgPrice: number;

  @Prop({ type: MongooseSchema.Types.Mixed, default: {} })
  tpOrderInfo: any; // Custom field

  // ---- Stop loss order params ------

  @Prop({ type: Number })
  slOrderId: number;

  @Prop({
    type: String,
    enum: enumCoinMOrderType,
  })
  slType: coinMOrderType;

  @Prop({ type: String, enum: ['BUY', 'SELL'] })
  slSide: 'BUY' | 'SELL';

  @Prop({ type: String, enum: ['LONG', 'SHORT'] })
  slPositionSide: 'LONG' | 'SHORT';

  // When order was executed on the exchange
  @Prop({ type: Number })
  slTimestamp: number;

  @Prop({ type: String })
  slOrigQty: string; // Count of contracts

  @Prop({ type: Number })
  slAvgPrice: number;

  @Prop({ type: MongooseSchema.Types.Mixed, default: {} })
  slOrderInfo: any; // Custom field
}

export const HhllUtStrategySchema =
  SchemaFactory.createForClass(HhllUtStrategy);

HhllUtStrategySchema.index({
  symbol: 1,
  status: 1,
  phase1OrderId: 1,
  phase1ClientOrderId: 1,
  slOrderId: 1,
  tpOrderId: 1,
});
