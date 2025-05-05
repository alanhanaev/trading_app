/* eslint-disable */
import Bottleneck from 'bottleneck';
import { USDMClient } from 'binance';
import { writeFileSync } from 'fs';
import Big from 'big.js';
import * as path from 'path';
import * as data from './data/usdmcrossbbstrategies.json';

const reqIntervalMs = 10000;

const bottleneckMethods: Array<keyof USDMClient> = [
  'getOrder',
  'cancelOrder',
  'getAggregateTrades',
  'getHistoricalTrades'
];

async function main() {
  const binanceClient = new ThrottledUSDMClient({
    api_key: 'VgvxbYLQHBs3l4NXY9I1lFysq9aeUhalU85M6jC75tJRcxSwKbhlfcwGHYPoPLqM',
    api_secret:
      'GtgvY5rKqE5Re1EfkhGqMar8a22MTGrFKWOCvBLYXWqBjZNnTXOPfLfY2GIORCHE',
  });
  
  await calcSummaryOfTrades(binanceClient);
}

async function calcSummaryOfTrades (binanceClient: ThrottledUSDMClient) {
  const symbol = 'BTCUSDT';
  
  const trades = await binanceClient.getAccountTrades({
    symbol,
    limit: 200,
  })
  
  console.log('trades', trades);
}

async function calcSlippage (binanceClient: ThrottledUSDMClient) {
  const symbol = 'BTCUSDT';
  let iter = 0;
  
  const dataAugmented = [];
  for (const dbItem of data) {
    if (dbItem?.status === 'PHASE_2_SL_ORDER_FILLED' && dbItem?.slType === 'STOP_MARKET') {
      iter++
      const slOrderId = parseInt(dbItem?.slOrderId?.$numberLong);
      
      const slOrder = await binanceClient.getOrder({
        symbol,
        orderId: slOrderId,
      });
      dbItem['slOriginStopPrice'] = slOrder.stopPrice;
      
      const originPrice = slOrder.stopPrice // 96900.8
      const avgPrice = slOrder.avgPrice; // 96907.8
      
      const slippage = calcAbsPctDiff(originPrice, avgPrice)
      
      dbItem['originPrice'] = originPrice;
      dbItem['avgPrice'] = avgPrice;
      dbItem['slippage'] = slippage;
      
      console.log(`SL ${dbItem.phase1PositionSide} orderId: ${slOrderId}, originPrice: ${originPrice}, avgPrice: ${avgPrice}, slippage: ${slippage} `)
      
      dataAugmented.push(dbItem);
    }
    
    if (dbItem?.status === 'PHASE_2_TP_ORDER_FILLED' && dbItem?.tpType === 'TAKE_PROFIT') {
      iter++
      const tpOrderId = parseInt(dbItem?.tpOrderId?.$numberLong);
      
      const tpOrder = await binanceClient.getOrder({
        symbol,
        orderId: tpOrderId,
      });
      dbItem['tpOriginPrice'] = tpOrder.price;
      dataAugmented.push(dbItem);
      
      const originPrice = tpOrder.price; // 96900.8
      const avgPrice = tpOrder.avgPrice; // 96907.8
      
      const slippage = calcAbsPctDiff(originPrice, avgPrice)
      
      dbItem['originPrice'] = originPrice;
      dbItem['avgPrice'] = avgPrice;
      dbItem['slippage'] = slippage;
      
      console.log(`TP ${dbItem.phase1PositionSide} orderId: ${tpOrderId}, originPrice: ${originPrice}, avgPrice: ${avgPrice}, slippage: ${slippage} `)
      
      dataAugmented.push(dbItem);
    }
  }
  
  jsonToFile('output.json', dataAugmented);
}

function calcAbsPctDiff(originPrice: string | number, avgPrice: string | number): string {
  const origin = new Big(originPrice);
  const avg    = new Big(avgPrice);
  
  // считаем (avg − origin) / origin × 100 и берём абсолютное значение
  const diffPct = avg
    .minus(origin)
    .div(origin)
    .times(100);
  
  // возвращаем уже без знака, с двумя десятичными
  return diffPct.toFixed(4);
}

function jsonToFile(filename, data) {
  const json = JSON.stringify(data, null, 2);

  const filePath = path.join(__dirname, `data/${filename}`);

  writeFileSync(filePath, json, 'utf-8');

  console.log('Файл сохранён:', filePath);
}

export class ThrottledUSDMClient extends USDMClient {
  private limiter = new Bottleneck({ minTime: reqIntervalMs });
  
  constructor(opts: any) {
    super(opts);
    
    for (const m of bottleneckMethods) {
      // @ts-ignore
      this[m] = this.limiter.wrap(
        (super[m] as any).bind(this)
      );
    }
  }
}
main();
