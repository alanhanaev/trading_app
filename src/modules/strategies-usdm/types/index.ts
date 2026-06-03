export interface Candle {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
}

export interface HhllPivotPoint {
  index: number;
  type: 'HH' | 'LL';
  price: number;
  time: number;
}

export interface HhllClassifiedPivotPoint extends HhllPivotPoint {
  classification: 'HH' | 'HL' | 'LH' | 'LL';
}

export type UtSignal = 'BUY' | 'SELL';

export interface UtAlert {
  index: number;
  time: number;
  price: number;
  signal: UtSignal;
}

export interface UtBotOptions {
  atrPeriod?: number; // default 10
  atrMultiplier?: number; // default 2
}

export interface WsOrder {
  clientOrderId: string;
  orderStatus: string;
  orderId: number;
  averagePrice?: number;
  originalOrderType?: string;
  orderFilledAccumulatedQuantity?: number;
  orderType?: string;
  side?: 'BUY' | 'SELL';
  positionSide?: 'LONG' | 'SHORT';
}

export enum HhllUtStatus {
  Started = 'STARTED',
  Phase1OrderPlaced = 'PHASE_1_ORDER_PLACED',
  Phase1OrderFullFilled = 'PHASE_1_ORDER_FULL_FILLED',
  Phase1OrderCancelled = 'PHASE_1_ORDER_CANCELLED',
  Phase1ErrorOrderWasNotFilled = 'PHASE_1_ORDER_WAS_NOT_FILLED',
  Phase2TpSlOrdersPlaced = 'PHASE_2_TP_SL_ORDERS_PLACED',
  Phase2TpOrderFilled = 'PHASE_2_TP_ORDER_FILLED',
  Phase2SlOrderFilled = 'PHASE_2_SL_ORDER_FILLED',
  Phase2ErrorTpSlOrdersFilledPartially = 'PHASE_2_ERROR_TP_SL_ORDERS_FILLED_PARTIALLY',
  Error = 'ERROR',
}

export type CommissionTrade = {
  commission: string;
  commissionAsset: string;
};

export type AggregatedTrade = {
  totalQty: string;
  totalQuoteAmount: string;
  aggregatedPrice: string;
};

export type OrderInfo = {
  trade: AggregatedTrade;
  commissions: CommissionTrade[];
};

export interface PnlResult {
  rawPnl: string;
  netPnl: string;
  exitPrice: string;
  exitQty: string;
}
