import { Injectable, Logger } from '@nestjs/common';
import {
  AllCoinsInformationResponse,
  MainClient,
  NewSpotOrderParams,
  OrderResponseFull,
  SymbolPrice,
} from 'binance';
import Big from 'big.js';
import { TradeService } from 'src/modules/trade/trade.service';
import config from 'src/config';

@Injectable()
export class BinanceService {
  private readonly logger = new Logger(BinanceService.name);
  private readonly binanceClient: MainClient;

  constructor(private tradeService: TradeService) {
    this.binanceClient = new MainClient({
      api_key: config.binance.apiKey,
      api_secret: config.binance.apiSecret,
    });
  }

  async exchangeETHToUSDT(amountInUSDT: string) {
    const priceTicker: SymbolPrice | SymbolPrice[] =
      await this.binanceClient.getSymbolPriceTicker({ symbol: 'ETHUSDT' });
    const price = Array.isArray(priceTicker)
      ? priceTicker[0].price
      : priceTicker.price;
    const amountInEth: Big = new Big(amountInUSDT).div(price);
    const balances = await this.binanceClient.getBalances();
    const ethCoin: AllCoinsInformationResponse = balances.find(
      (balance: AllCoinsInformationResponse) => balance.coin === 'ETH',
    );

    if (amountInEth.gt(ethCoin.free)) return;

    const order: NewSpotOrderParams = {
      symbol: 'ETHUSDT',
      quantity: +amountInEth.toFixed(4, 0),
      side: 'SELL',
      type: 'MARKET',
      newOrderRespType: 'FULL',
    };
    const res: OrderResponseFull = (await this.binanceClient.submitNewOrder(
      order,
    )) as OrderResponseFull;

    const tradeData = {
      orderId: res.orderId,
      status: res.status,
      side: res.side,
      type: res.type,
    };
    await this.tradeService.createTrade(tradeData);
    this.logger.log('Success trade', tradeData);
  }

  async exchangeUSDTToETH(amountInUSDT: string) {
    const balances = await this.binanceClient.getBalances();
    const usdtCoin: AllCoinsInformationResponse = balances.find(
      (balance: AllCoinsInformationResponse) => balance.coin === 'USDT',
    );

    if (new Big(amountInUSDT).gt(usdtCoin.free)) return;

    const order: NewSpotOrderParams = {
      symbol: 'ETHUSDT',
      quoteOrderQty: +amountInUSDT,
      side: 'BUY',
      type: 'MARKET',
      newOrderRespType: 'FULL',
    };
    const res: OrderResponseFull = (await this.binanceClient.submitNewOrder(
      order,
    )) as OrderResponseFull;

    const tradeData = {
      orderId: res.orderId,
      status: res.status,
      side: res.side,
      type: res.type,
    };
    await this.tradeService.createTrade(tradeData);
    this.logger.log('Success trade', tradeData);
  }

  async defineAction(
    minAmountInUSDT: string,
  ): Promise<'SELL' | 'BUY' | 'NOTHING'> {
    const balances = await this.binanceClient.getBalances();
    const ethCoin: AllCoinsInformationResponse = balances.find(
      (balance: AllCoinsInformationResponse) => balance.coin === 'ETH',
    );
    const usdtCoin: AllCoinsInformationResponse = balances.find(
      (balance: AllCoinsInformationResponse) => balance.coin === 'USDT',
    );

    const priceTicker: SymbolPrice | SymbolPrice[] =
      await this.binanceClient.getSymbolPriceTicker({ symbol: 'ETHUSDT' });
    const price = Array.isArray(priceTicker)
      ? priceTicker[0].price
      : priceTicker.price;
    const ethInUSDT: Big = new Big(ethCoin.free).mul(price);

    const isEnoughUSDT: boolean = new Big(usdtCoin.free).gte(minAmountInUSDT);
    const isEnoughETH: boolean = ethInUSDT.gte(minAmountInUSDT);
    if (!isEnoughUSDT && !isEnoughETH) {
      return 'NOTHING';
    }
    // TODO Replace
    return ethInUSDT.gt(usdtCoin.free) ? 'SELL' : 'BUY';
  }

  async exchangeTask() {
    try {
      const amountInUSDT: string = '5.5';
      const action: 'SELL' | 'BUY' | 'NOTHING' =
        await this.defineAction(amountInUSDT);

      switch (action) {
        case 'SELL':
          await this.exchangeETHToUSDT(amountInUSDT);
          break;
        case 'BUY':
          await this.exchangeUSDTToETH(amountInUSDT);
          break;
      }
    } catch (error: any) {
      this.logger.error(error);
    }
  }
}
