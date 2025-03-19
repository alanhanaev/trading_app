import { Injectable, Logger } from '@nestjs/common';
import { Kline } from 'binance';
import Big from 'big.js';

@Injectable()
export class CommonCalcService {
  private readonly logger = new Logger(CommonCalcService.name);

  constructor() {}

  volumesAndClosesFromKlines(klines: Kline[]): {
    volumes: number[];
    closePrices: number[];
  } {
    const closePrices: number[] = klines.map(
      (kline: Kline) => +new Big(kline[4]).toFixed(6),
    );
    const volumes: number[] = klines.map(
      (kline: Kline) => +new Big(kline[5]).toFixed(6),
    );
    return {
      closePrices,
      volumes,
    };
  }

  calculate_PMAR(
    closeList: number[],
    volumeList: number[],
    parameterVWMA: number,
  ): number[] {
    const closeVolumeMultiply: number[] = [];

    // Array preparation C * V
    for (let i = 0; i < closeList.length; i++) {
      closeVolumeMultiply.push(closeList[i] * volumeList[i]);
    }

    // Sum C * V at one window for parameterVWMA
    const closeVolumeMultiplySum: number[] = [];
    for (let i = 0; i < closeList.length; i++) {
      if (i >= parameterVWMA - 1) {
        const sliceCV = closeVolumeMultiply.slice(
          i - (parameterVWMA - 1),
          i + 1,
        );
        closeVolumeMultiplySum.push(sliceCV.reduce((a, b) => a + b, 0));
      }
    }

    // Sum V at one window for parameterVWMA
    const volumeSum: number[] = [];
    for (let i = 0; i < volumeList.length; i++) {
      if (i >= parameterVWMA - 1) {
        const sliceVol = volumeList.slice(i - (parameterVWMA - 1), i + 1);
        volumeSum.push(sliceVol.reduce((a, b) => a + b, 0));
      }
    }

    // Calculating VWMA for every bar, when there is enought data
    const listVWMA: number[] = [];
    for (let i = 0; i < volumeSum.length; i++) {
      listVWMA.push(closeVolumeMultiplySum[i] / volumeSum[i]);
    }

    // PMAR = VWMA / ClosePrice
    const slicedCloseList = closeList.slice(parameterVWMA - 1);

    const listPMAR: number[] = [];
    for (let i = 0; i < volumeSum.length; i++) {
      listPMAR.push(listVWMA[i] / slicedCloseList[i]);
    }

    return listPMAR;
  }

  percentile(sampleList: number[], item: number): number {
    const sortedSample = [...sampleList].sort((a, b) => a - b);
    const place = sortedSample.indexOf(item);
    return (place / sampleList.length) * 100;
  }

  ewmAdjustTrue(values: number[], span: number): number[] {
    if (!values.length) return [];

    const alpha = 2 / (span + 1);

    // eslint-disable-next-line
    const ewmArray: number[] = new Array(values.length).fill(NaN);

    let weightedSum = 0;
    let weightedFactor = 0;

    for (let i = 0; i < values.length; i++) {
      const x = values[i];
      // We are updating sum and factor
      weightedSum = weightedSum * (1 - alpha) + alpha * x;
      weightedFactor = weightedFactor * (1 - alpha) + alpha;
      // Summary EWM:
      ewmArray[i] = weightedSum / weightedFactor;
    }

    return ewmArray;
  }

  /**
   * Calculating Simple Moving Average (SMA) for all close price items
   * @param values
   * @param period
   */
  calculateSMA(values: number[], period: number): number[] {
    if (!values.length) return [];

    // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment
    const smaArray: number[] = new Array(values.length).fill(NaN);
    let sum = 0;

    for (let i = 0; i < values.length; i++) {
      const x = values[i];
      sum += x;

      if (i < period) {
        smaArray[i] = sum / (i + 1);
      } else {
        sum -= values[i - period];
        smaArray[i] = sum / period;
      }
    }

    return smaArray;
  }

  calculate_PMARP(
    closeList: number[],
    volumeList: number[],
    parameterVWMA: number,
    parameterPMARP: number,
  ): number {
    // Getting array PMAR
    const listPMAR = this.calculate_PMAR(closeList, volumeList, parameterVWMA);
    parameterVWMA = parameterVWMA - 1;

    const answerList: number[] = [];

    // Fill first elements like NaN (no data for procentile)
    for (let i = 0; i < parameterVWMA + parameterPMARP; i++) {
      answerList.push(NaN);
    }

    // Calculating PMARP (percentile) for every item, starting from (parameterVWMA+parameterPMARP)
    for (let i = parameterVWMA + parameterPMARP; i < listPMAR.length; i++) {
      const sampleList = listPMAR.slice(i - parameterPMARP, i);
      const p = this.percentile(sampleList, listPMAR[i - 1]);
      answerList.push(p);
    }

    // Return last available value
    return answerList[answerList.length - 1];
  }

  calculate_BBWP(
    closeList: number[],
    parameterSMA: number,
    parameterBBWP: number,
  ): number {
    parameterSMA = parameterSMA - 1;

    // Calculating Bollinger Band Width (BBW) = 4 * std / ClosePrice
    // std is counting for window parameterSMA
    const listBBW: number[] = [];
    for (let i = 0; i < closeList.length; i++) {
      if (i >= parameterSMA - 1) {
        const sample = closeList.slice(i - (parameterSMA - 1), i + 1);
        const mean = sample.reduce((acc, val) => acc + val, 0) / parameterSMA;
        const variance =
          sample.reduce((acc, val) => acc + (val - mean) ** 2, 0) /
          parameterSMA;
        const stddev = Math.sqrt(variance);

        listBBW.push((4 * stddev) / closeList[i]);
      }
    }

    // Now we are calculating BBW (BBWP)
    const answerList: number[] = [];
    for (let i = 0; i < parameterSMA + parameterBBWP; i++) {
      answerList.push(NaN);
    }

    for (let i = parameterSMA + parameterBBWP; i < listBBW.length; i++) {
      const sampleList = listBBW.slice(i - parameterBBWP, i);
      const p = this.percentile(sampleList, listBBW[i - 1]);
      answerList.push(p);
    }

    return answerList.slice(-1)[0];
  }
}
