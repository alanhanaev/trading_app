import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { PbmStrategy } from './schemas/pbm-strategy.schema';
import { Model, FilterQuery } from 'mongoose';

@Injectable()
export class PbmStrategyDbService {
  private readonly logger = new Logger(PbmStrategyDbService.name);

  constructor(
    @InjectModel(PbmStrategy.name)
    private readonly pbmStrategyModel: Model<PbmStrategy>,
  ) {}

  async createPbMStrategy(data: Partial<PbmStrategy>): Promise<PbmStrategy> {
    const strategy = new this.pbmStrategyModel(data);
    return strategy.save();
  }

  // Функция поиска с параметрами; если фильтр не передан – возвращает все записи
  async findAllPbMStrategies(
    filter: FilterQuery<PbmStrategy> = {},
  ): Promise<PbmStrategy[]> {
    return this.pbmStrategyModel.find(filter).exec();
  }

  // Функция для извлечения одной записи по параметрам
  async findOnePbMStrategy(
    filter: FilterQuery<PbmStrategy>,
  ): Promise<PbmStrategy | null> {
    return this.pbmStrategyModel.findOne(filter).exec();
  }
}
