import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { CoinMPbmStrategy } from '../schemas/coinm-pbm-strategy.schema';
import { Model, FilterQuery } from 'mongoose';

@Injectable()
export class CoinMPbmStrategyDbService {
  private readonly logger = new Logger(CoinMPbmStrategyDbService.name);

  constructor(
    @InjectModel(CoinMPbmStrategy.name)
    private readonly pbmStrategyModel: Model<CoinMPbmStrategy>,
  ) {}

  async create(
    data: Partial<CoinMPbmStrategy>,
  ): Promise<CoinMPbmStrategy> {
    const strategy = new this.pbmStrategyModel(data);
    return strategy.save();
  }

  // Функция поиска с параметрами; если фильтр не передан – возвращает все записи
  async findAll(
    filter: FilterQuery<CoinMPbmStrategy> = {},
  ): Promise<CoinMPbmStrategy[]> {
    return this.pbmStrategyModel.find(filter).exec();
  }

  // Функция для извлечения одной записи по параметрам
  async findOne(
    filter: FilterQuery<CoinMPbmStrategy>,
  ): Promise<CoinMPbmStrategy | null> {
    return this.pbmStrategyModel.findOne(filter).exec();
  }

  async exists(filter: FilterQuery<CoinMPbmStrategy>): Promise<boolean> {
    return !!(await this.pbmStrategyModel.exists(filter).exec());
  }

  async update(
    _id: string,
    setAttrs: Partial<CoinMPbmStrategy>,
    pushAttrs: object | null = null,
  ): Promise<CoinMPbmStrategy> {
    const updated =
      await this.pbmStrategyModel.findByIdAndUpdate<CoinMPbmStrategy>(
        { _id },
        { $set: setAttrs, $push: pushAttrs ? pushAttrs : {} },
        { new: true },
      );
    return updated;
  }
}
