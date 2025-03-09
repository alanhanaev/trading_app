import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { PbmStrategy } from './schemas/pbm-strategy.schema';
import { Model, FilterQuery, UpdateQuery } from 'mongoose';

@Injectable()
export class PbmStrategyDbService {
  private readonly logger = new Logger(PbmStrategyDbService.name);

  constructor(
    @InjectModel(PbmStrategy.name)
    private readonly pbmStrategyModel: Model<PbmStrategy>,
  ) {}

  async create(data: Partial<PbmStrategy>): Promise<PbmStrategy> {
    const strategy = new this.pbmStrategyModel(data);
    return strategy.save();
  }

  // Функция поиска с параметрами; если фильтр не передан – возвращает все записи
  async findAll(filter: FilterQuery<PbmStrategy> = {}): Promise<PbmStrategy[]> {
    return this.pbmStrategyModel.find(filter).exec();
  }

  // Функция для извлечения одной записи по параметрам
  async findOne(filter: FilterQuery<PbmStrategy>): Promise<PbmStrategy | null> {
    return this.pbmStrategyModel.findOne(filter).exec();
  }

  async exists(filter: FilterQuery<PbmStrategy>): Promise<boolean> {
    return !!(await this.pbmStrategyModel.exists(filter).exec());
  }

  async update(
    _id: string,
    setAttrs: Partial<PbmStrategy>,
    pushAttrs: object | null = null,
  ): Promise<PbmStrategy> {
    const updated = await this.pbmStrategyModel.findByIdAndUpdate<PbmStrategy>(
      { _id },
      { $set: setAttrs, $push: pushAttrs ? pushAttrs : {} },
      { new: true },
    );
    return updated;
  }
}
