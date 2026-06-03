import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, FilterQuery } from 'mongoose';
import { HhllUtStrategy } from 'src/modules/strategies-usdm/db/schemas/hhll-ut-strategy.schema';

@Injectable()
export class HhllStrategyDbService {
  private readonly logger = new Logger(HhllStrategyDbService.name);

  constructor(
    @InjectModel(HhllUtStrategy.name)
    private readonly strategyModel: Model<HhllUtStrategy>,
  ) {}

  async create(data: Partial<HhllUtStrategy>): Promise<HhllUtStrategy> {
    const doc = new this.strategyModel(data);
    return doc.save();
  }

  async findAll(
    filter: FilterQuery<HhllUtStrategy> = {},
  ): Promise<HhllUtStrategy[]> {
    return this.strategyModel.find(filter).exec();
  }

  async findOne(
    filter: FilterQuery<HhllUtStrategy>,
  ): Promise<HhllUtStrategy | null> {
    return this.strategyModel.findOne(filter).exec();
  }

  async exists(filter: FilterQuery<HhllUtStrategy>): Promise<boolean> {
    return !!(await this.strategyModel.exists(filter).exec());
  }

  async update(
    _id: string,
    setAttrs: Partial<HhllUtStrategy>,
    pushAttrs: object | null = null,
  ): Promise<HhllUtStrategy> {
    return this.strategyModel.findByIdAndUpdate<HhllUtStrategy>(
      { _id },
      { $set: setAttrs, $push: pushAttrs ? pushAttrs : {} },
      { new: true },
    );
  }
}
