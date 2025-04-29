import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Schema as MongooseSchema, Document, HydratedDocument } from 'mongoose';
import { enumCoinMOrderType, coinMOrderType } from 'src/types/order-types';

export type UsdMCrossBBStrategyDocument = HydratedDocument<UsdMCrossBBStrategy>;

export enum CrossBBStatus {
  Started = 'STARTED',
  Phase1LimitOrderPlaced = 'PHASE_1_LIMIT_ORDER_PLACED',
  Phase1LimitOrderFullFilled = 'PHASE_1_LIMIT_ORDER_FULL_FILLED',
  Phase1LimitOrderCancelled = 'PHASE_1_LIMIT_ORDER_CANCELLED',
  Phase1ErrorLimitOrderWasNotFilled = 'PHASE_1_LIMIT_ORDER_WAS_NOT_FILLED',
  Phase1LimitOrderFilledPartially = 'PHASE_1_LIMIT_ORDER_FILLED_PARTIALLY',
  Phase2TpSlOrdersPlaced = 'PHASE_2_TP_SL_ORDERS_PLACED',
  Phase2TpOrderFilled = 'PHASE_2_TP_ORDER_FILLED',
  Phase2SlOrderFilled = 'PHASE_2_SL_ORDER_FILLED',
  Phase2ErrorTpSlOrdersFilledPartially = 'PHASE_2_ERROR_TP_SL_ORDERS_FILLED_PARTIALLY',
  Error = 'ERROR',
}

export const CrossBbActiveStatuses = [
  CrossBBStatus.Started,
  CrossBBStatus.Phase1LimitOrderPlaced,
  CrossBBStatus.Phase1LimitOrderCancelled,
  CrossBBStatus.Phase1LimitOrderFullFilled,
  CrossBBStatus.Phase1LimitOrderFilledPartially,
  CrossBBStatus.Phase2TpSlOrdersPlaced,
];

@Schema({ timestamps: true, versionKey: false })
export class UsdMCrossBBStrategy extends Document {
  @Prop({
    type: String,
    required: true,
    enum: Object.values(CrossBBStatus).filter(
      (value) => typeof value === 'string',
    ),
  })
  status: CrossBBStatus;

  @Prop({ type: [String], default: [] })
  errorMessages: string[];

  @Prop({ type: String })
  symbol: string;

  @Prop({ type: String })
  baseAsset: string;

  @Prop({ type: String })
  quoteAsset: string;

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

  // Used for debugging, we will know is our ws connection stable
  @Prop({ type: String, enum: ['ws', 'fn'] })
  phase1SourceOfOrderConfirm: 'ws' | 'fn';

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

  // Used for debugging, we will know is our ws connection stable
  @Prop({ type: String, enum: ['ws', 'fn'] })
  tpSourceOfOrderConfirm: 'ws' | 'fn';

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

  // Used for debugging, we will know is our ws connection stable
  @Prop({ type: String, enum: ['ws', 'fn'] })
  slSourceOfOrderConfirm: 'ws' | 'fn';

  @Prop({ type: MongooseSchema.Types.Mixed, default: {} })
  slOrderInfo: any; // Custom field
}

export const UsdMCrossBBStrategySchema =
  SchemaFactory.createForClass(UsdMCrossBBStrategy);

UsdMCrossBBStrategySchema.index({
  symbol: 1,
  status: 1,
  phase1OrderId: 1,
  tpOrderId: 1,
  slOrderId: 1,
});
