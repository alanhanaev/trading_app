import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { UsdMCrossBBStrategy } from 'src/modules/db/schemas/usdm-cross-bb-strategy.schema';
import { Model, FilterQuery } from 'mongoose';

@Injectable()
export class UsdmCrossBbStrategyDbService {
  private readonly logger = new Logger(UsdmCrossBbStrategyDbService.name);

  constructor(
    @InjectModel(UsdMCrossBBStrategy.name)
    private readonly crossBBStrategyModel: Model<UsdMCrossBBStrategy>,
  ) {}

  async create(
    data: Partial<UsdMCrossBBStrategy>,
  ): Promise<UsdMCrossBBStrategy> {
    const strategy = new this.crossBBStrategyModel(data);
    return strategy.save();
  }

  // Функция поиска с параметрами; если фильтр не передан – возвращает все записи
  async findAll(
    filter: FilterQuery<UsdMCrossBBStrategy> = {},
  ): Promise<UsdMCrossBBStrategy[]> {
    return this.crossBBStrategyModel.find(filter).exec();
  }

  // Функция для извлечения одной записи по параметрам
  async findOne(
    filter: FilterQuery<UsdMCrossBBStrategy>,
  ): Promise<UsdMCrossBBStrategy | null> {
    return this.crossBBStrategyModel.findOne(filter).exec();
  }

  async exists(filter: FilterQuery<UsdMCrossBBStrategy>): Promise<boolean> {
    return !!(await this.crossBBStrategyModel.exists(filter).exec());
  }

  async update(
    _id: string,
    setAttrs: Partial<UsdMCrossBBStrategy>,
    pushAttrs: object | null = null,
  ): Promise<UsdMCrossBBStrategy> {
    const updated =
      await this.crossBBStrategyModel.findByIdAndUpdate<UsdMCrossBBStrategy>(
        { _id },
        { $set: setAttrs, $push: pushAttrs ? pushAttrs : {} },
        { new: true },
      );
    return updated;
  }
}
