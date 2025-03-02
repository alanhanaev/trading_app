import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Trade } from './schemas/trade.schema';
import { Model } from 'mongoose';

@Injectable()
export class TradeService {
  private readonly logger = new Logger(TradeService.name);

  constructor(
    @InjectModel(Trade.name) private readonly tradeModel: Model<Trade>,
  ) {}

  async createTrade(data: Partial<Trade>): Promise<Trade> {
    const trade = new this.tradeModel(data);
    return trade.save();
  }

  async findAllTrades(): Promise<Trade[]> {
    return this.tradeModel.find().exec();
  }
}
