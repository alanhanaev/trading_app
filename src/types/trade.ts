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
