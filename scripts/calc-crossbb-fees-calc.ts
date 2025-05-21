import mongoose from 'mongoose';
import Big from 'big.js';
import {
  UsdMCrossBBStrategySchema,
  CrossBBStatus,
} from '../src/modules/db/schemas/usdm-cross-bb-strategy.schema';

const DATE_FROM = new Date('2025-05-05T00:00:00.000Z'); // начиная с 5 мая включительно

async function positionOpeningInfo(Model: mongoose.Model<any>) {
  const docs = await Model.find({
    createdAt: { $gte: DATE_FROM },
    status: {
      $in: [
        CrossBBStatus.Phase2ErrorTpSlOrdersFilledPartially,
        CrossBBStatus.Phase2TpOrderFilled,
        CrossBBStatus.Phase2SlOrderFilled,
      ],
    },
    'phase1OrderInfo.commissions.0': { $exists: true },
  })
    .lean()
    .exec();

  let count002 = 0;
  let count005 = 0;
  let totalSavings = Big(0);
  const diffFraction = Big(0.03).div(100); // 0.03% → 0.0003

  for (const doc of docs) {
    const comm = Big(doc.phase1OrderInfo.commissions[0].commission);
    const total = Big(doc.phase1OrderInfo.trade.totalQuoteAmount);
    const pct = comm.div(total).times(100);
    const rounded = Number(pct.toFixed(2));

    if (rounded === 0.02) {
      count002++;
    } else if (rounded === 0.05) {
      count005++;
      totalSavings = totalSavings.plus(total.times(diffFraction));
    }
  }

  console.log('=== Position Opening Info ===');
  console.log(`phase1 0.02%: ${count002}`);
  console.log(`phase1 0.05%: ${count005}`);
  console.log(`Сэкономили бы при phase1: ${totalSavings.toFixed(8)} USDT`);
}

async function closeWithTakeProfit(Model: mongoose.Model<any>) {
  const docs = await Model.find({
    createdAt: { $gte: DATE_FROM },
    status: CrossBBStatus.Phase2TpOrderFilled,
    'tpOrderInfo.commissions.0': { $exists: true },
  })
    .lean()
    .exec();

  let count002 = 0;
  let count005 = 0;
  let totalSavings = Big(0);
  let last002Date: Date | null = null;
  const diffFraction = Big(0.03).div(100);

  for (const doc of docs) {
    const comm = Big(doc.tpOrderInfo.commissions[0].commission);
    const total = Big(doc.tpOrderInfo.trade.totalQuoteAmount);
    const pct = comm.div(total).times(100);
    const rounded = Number(pct.toFixed(2));

    if (rounded === 0.02) {
      count002++;
      const created = new Date(doc.createdAt);
      if (!last002Date || created > last002Date) {
        last002Date = created;
      }
    } else if (rounded === 0.05) {
      count005++;
      totalSavings = totalSavings.plus(total.times(diffFraction));
    }
  }

  console.log('=== Close with Take Profit ===');
  console.log(`tp 0.02%: ${count002}`);
  console.log(`tp 0.05%: ${count005}`);
  console.log(`Сэкономили бы при TP: ${totalSavings.toFixed(8)} USDT`);
  if (last002Date) {
    console.log(`Дата последнего 0.02% TP: ${last002Date.toISOString()}`);
  } else {
    console.log('Не найдено TP с 0.02% комиссии.');
  }
}

async function closeWithStopLoss(Model: mongoose.Model<any>) {
  const docs = await Model.find({
    createdAt: { $gte: DATE_FROM },
    status: CrossBBStatus.Phase2SlOrderFilled,
    'tpOrderInfo.commissions.0': { $exists: true },
  })
    .lean()
    .exec();

  let count002 = 0;
  let count005 = 0;
  let totalSavings = Big(0);
  const diffFraction = Big(0.03).div(100);

  for (const doc of docs) {
    const comm = Big(doc.tpOrderInfo.commissions[0].commission);
    const total = Big(doc.tpOrderInfo.trade.totalQuoteAmount);
    const pct = comm.div(total).times(100);
    const rounded = Number(pct.toFixed(2));

    if (rounded === 0.02) {
      count002++;
    } else if (rounded === 0.05) {
      count005++;
      totalSavings = totalSavings.plus(total.times(diffFraction));
    }
  }

  console.log('=== Close with Stop Loss ===');
  console.log(`sl 0.02%: ${count002}`);
  console.log(`sl 0.05%: ${count005}`);
  console.log(`Сэкономили бы при SL: ${totalSavings.toFixed(8)} USDT`);
}

async function main() {
  await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/your-db');
  const Model = mongoose.model('UsdMCrossBBStrategy', UsdMCrossBBStrategySchema);

  await positionOpeningInfo(Model);
  await closeWithTakeProfit(Model);
  await closeWithStopLoss(Model);

  await mongoose.disconnect();
}

main().catch(console.error);
