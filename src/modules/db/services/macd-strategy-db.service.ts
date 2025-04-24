import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { MacdStrategy } from '../schemas/macd-strategy.schema';
import { Model, FilterQuery } from 'mongoose';

@Injectable()
export class MacdStrategyDbService {
  private readonly logger = new Logger(MacdStrategyDbService.name);

  constructor(
    @InjectModel(MacdStrategy.name)
    private readonly pbmStrategyModel: Model<MacdStrategy>,
  ) {}

  async create(data: Partial<MacdStrategy>): Promise<MacdStrategy> {
    const strategy = new this.pbmStrategyModel(data);
    return strategy.save();
  }

  // Функция поиска с параметрами; если фильтр не передан – возвращает все записи
  async findAll(
    filter: FilterQuery<MacdStrategy> = {},
  ): Promise<MacdStrategy[]> {
    return this.pbmStrategyModel.find(filter).exec();
  }

  async findOne(
    filter: FilterQuery<MacdStrategy>,
  ): Promise<MacdStrategy | null> {
    return this.pbmStrategyModel.findOne(filter).exec();
  }

  async exists(filter: FilterQuery<MacdStrategy>): Promise<boolean> {
    return !!(await this.pbmStrategyModel.exists(filter).exec());
  }

  async update(
    _id: string,
    setAttrs: Partial<MacdStrategy>,
    pushAttrs: object | null = null,
  ): Promise<MacdStrategy> {
    const updated = await this.pbmStrategyModel.findByIdAndUpdate<MacdStrategy>(
      { _id },
      { $set: setAttrs, $push: pushAttrs ? pushAttrs : {} },
      { new: true },
    );
    return updated;
  }
}
