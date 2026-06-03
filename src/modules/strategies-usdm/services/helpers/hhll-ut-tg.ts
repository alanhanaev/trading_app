import { TelegramService } from 'src/modules/telegram/telegram.service';
import * as dayjs from 'dayjs';

export class HhllUtTgService {
  static async sendTgMsgTemp({
    tgService,
    positionSide,
    symbol,
    entryPrice,
    quoteAsset,
    tpPrice,
    slPrice,
  }: {
    tgService: TelegramService;
    positionSide: 'LONG' | 'SHORT' | 'BOTH';
    symbol: string;
    entryPrice: string;
    quoteAsset: string;
    tpPrice: string;
    slPrice: string;
  }) {
    const timestamp = dayjs().valueOf();
    const sideEmoji = positionSide === 'LONG' ? '\u{1F4C8}' : '\u{1F4C9}';
    const timeFormatted = dayjs(timestamp).format('MMMM D, YYYY h:mm A');

    const text =
      `<b>${sideEmoji} USDⓈ-M Futures strategy "HHLL" for ${symbol}</b> \n\n` +
      `${positionSide} position opened\n` +
      `Entry price: ${entryPrice} ${quoteAsset} \n` +
      `Take profit price: ${tpPrice} USDT \n` +
      `Stop loss price: ${slPrice} USDT \n` +
      `Time: ${timeFormatted} UTC`;
    await tgService.sendTempMessage(text);
  }

  static async sendTgMsgPositionOpened({
    tgService,
    positionSide,
    symbol,
    orderId,
    baseQtyAmount,
    quoteQtyAmount,
    entryPrice,
    tpPrice,
    slPrice,
    baseAsset,
    quoteAsset,
    leverage,
  }: {
    tgService: TelegramService;
    positionSide: 'LONG' | 'SHORT' | 'BOTH';
    symbol: string;
    orderId: number;
    baseQtyAmount: string;
    quoteQtyAmount: string;
    entryPrice: string;
    tpPrice: string;
    slPrice: string;
    baseAsset: string;
    quoteAsset: string;
    leverage: number;
  }) {
    const timestamp = dayjs().valueOf();
    const sideEmoji = positionSide === 'LONG' ? '\u{1F4C8}' : '\u{1F4C9}';
    const timeFormatted = dayjs(timestamp).format('MMMM D, YYYY h:mm A');

    const text =
      `<b>${sideEmoji} USDⓈ-M Futures strategy "HHLL" for ${symbol}</b> \n\n` +
      `${positionSide} position opened\n` +
      `Entry amount: ${baseQtyAmount} ${baseAsset}(${quoteQtyAmount} ${quoteAsset})\n` +
      `Entry price: ${entryPrice} ${quoteAsset} \n` +
      `Take profit price: ${tpPrice} ${quoteAsset} \n` +
      `Stop loss price: ${slPrice} ${quoteAsset} \n` +
      `Order id: ${orderId} \n` +
      `Leverage: ${leverage}x` +
      `Time: ${timeFormatted} UTC`;
    await tgService.sendMessage(text);
  }

  static async sendTgMsgTpSlOrderPerformed({
    tgService,
    symbol,
    orderId,
    positionSide,
    exitBaseQtyAmount,
    exitQuoteQtyAmount,
    exitPrice,
    tpOrderId,
    slOrderId,
    baseAsset,
    quoteAsset,
    netPnl,
  }: {
    tgService: TelegramService;
    symbol: string;
    orderId: number;
    positionSide: 'LONG' | 'SHORT';
    exitBaseQtyAmount: string | number;
    exitQuoteQtyAmount: string;
    exitPrice: string | number;
    tpOrderId?: number;
    slOrderId?: number;
    baseAsset: string;
    quoteAsset: string;
    netPnl: string;
  }) {
    const timestamp = dayjs().valueOf();
    const sideEmoji = positionSide === 'LONG' ? '\u{1F4C8}' : '\u{1F4C9}';
    const timeFormatted = dayjs(timestamp).format('MMMM D, YYYY h:mm A');

    const text =
      `<b>${sideEmoji} USDⓈ-M Futures strategy "HHLL" for ${symbol}</b> \n\n` +
      `${tpOrderId ? 'Take profit' : 'Stop loss'} order was triggered\n` +
      `Pnl: ${netPnl} ${quoteAsset} (without refund) \n` +
      `Exit amount: ${exitBaseQtyAmount} ${baseAsset}(${exitQuoteQtyAmount} ${quoteAsset}) \n` +
      `Exit price: ${exitPrice} ${quoteAsset}\n` +
      `Position orderId: ${orderId}\n` +
      `${tpOrderId ? 'TP' : 'SL'} order id: ${tpOrderId || slOrderId} \n` +
      `Time: ${timeFormatted} UTC`;
    await tgService.sendMessage(text);
  }

  static async sendTgMsgTpSlPartiallyFilled({
    tgService,
    symbol,
    baseAsset,
    orderId,
    tpOrderId,
    tpExecutedQty,
    slOrderId,
    slExecutedQty,
  }: {
    tgService: TelegramService;
    symbol: string;
    baseAsset: string;
    orderId: number;
    tpOrderId: number;
    tpExecutedQty: string;
    slOrderId: number;
    slExecutedQty: string;
  }) {
    const timestamp = dayjs().valueOf();
    const timeFormatted = dayjs(timestamp).format('MMMM D, YYYY h:mm A');

    const text =
      `<b>USDⓈ-M Futures strategy "HHLL" for ${symbol}</b> \n\n` +
      `Unsuccessful trade - Take profit and stop loss orders were partially filled\n` +
      `Position opening order id: ${orderId} \n` +
      `Take profit order id: ${tpOrderId} \n` +
      `Take profit executed qty: ${tpExecutedQty} ${baseAsset} \n` +
      `Stop loss order id: ${slOrderId} \n` +
      `Stop loss executed qty: ${slExecutedQty} ${baseAsset} \n` +
      `Time: ${timeFormatted} UTC`;
    await tgService.sendMessage(text);
  }

  static async sendTgMsgError({
    tgService,
    errorMsg,
  }: {
    tgService: TelegramService;
    errorMsg: string;
  }) {
    const text = `\u{2757} Error\n\n` + errorMsg;
    await tgService.sendSystemMessage(text);
  }
}
