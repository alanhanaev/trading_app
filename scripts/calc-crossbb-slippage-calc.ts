import mongoose from 'mongoose';
import Big from 'big.js';
import { USDMClient } from 'binance';
import {
  UsdMCrossBBStrategySchema,
  CrossBBStatus,
} from '../src/modules/db/schemas/usdm-cross-bb-strategy.schema';

const DATE_FROM = new Date('2025-05-05T00:00:00.000Z'); // начиная с 5 мая включительно
const DATE_TO   = new Date('2025-05-10T00:00:00.000Z');
const symbol   = 'BTCUSDT';

/**
 * Проходит по сделкам со SL, считает slippage и выводит отчёт.
 * @param binanceClient – экземпляр USDMClient
 * @param Model – mongoose-модель
 * @param limit – необязательный параметр: если передать число, обработается только limit записей
 */
async function checkAllSlOrdersForSlippage(
  binanceClient: USDMClient,
  Model: mongoose.Model<any>,
  limit?: number,
) {
  const docs = await Model.find({
    createdAt: { $gte: DATE_FROM, $lte: DATE_TO },
    status:   CrossBBStatus.Phase2SlOrderFilled,
  })
    .lean()
    .exec();
  
  const slippages: Big[] = [];
  let sum = Big(0);
  
  for (let i = 0; i < docs.length; i++) {
    if (limit !== undefined && slippages.length >= limit) break;
    
    const doc = docs[i];
    const fillAvg = Big(doc.slAvgPrice as number);
    if (fillAvg.eq(0)) continue; // пропускаем нулевой fillAvg
    const slOrderId = Number(doc.slOrderId);
    
    // задержка 1 секунда между запросами (чтобы не спамить API)
    if (i > 0) await new Promise(res => setTimeout(res, 3000));
    
    const orderInfo = await binanceClient.getOrder({ symbol, orderId: slOrderId });
    if (orderInfo.status !== 'FILLED') continue; // только FILLED-ордера
    
    const stop = Big(orderInfo.stopPrice as string);
    // slippage в процентах: (исполненная – целевая) / целевая * 100
    const slippage = fillAvg.minus(stop).div(stop).times(100);
    
    slippages.push(slippage);
    sum = sum.plus(slippage);
    
    console.log(
      `Order ${slOrderId}: status = ${orderInfo.status}, ` +
      `target = ${stop.toString()}, ` +
      `executed = ${fillAvg.toString()}, ` +
      `slippage = ${slippage.toFixed(4)}%`
    );
  }
  
  if (slippages.length > 0) {
    const avg = sum.div(slippages.length);
    console.log(`\nAverage slippage for ${slippages.length} orders: ${avg.toFixed(4)}%`);
  } else {
    console.log('No orders processed.');
  }
}

async function main() {
  const binanceClient = new USDMClient({
    api_key: '',
    api_secret: '',
  });
  
  await mongoose.connect(process.env.MONGODB_URI || '');
  const Model = mongoose.model(
    'UsdMCrossBBStrategy',
    UsdMCrossBBStrategySchema,
  );
  
  // Без limit: пройдёт по всем документам
  // await checkAllSlOrdersForSlippage(binanceClient, Model);
  
  // С limit = 3: обработаем только первые 3 SL-ордера и выведем среднее по ним
  await checkAllSlOrdersForSlippage(binanceClient, Model);
  
  await mongoose.disconnect();
}

main().catch(console.error);
