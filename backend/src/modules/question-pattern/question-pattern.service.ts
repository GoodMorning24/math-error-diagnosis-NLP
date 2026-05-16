import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { QuestionPattern } from './schemas/question-pattern.schema';

@Injectable()
export class QuestionPatternService {
  constructor(
    @InjectModel(QuestionPattern.name)
    private patternModel: Model<QuestionPattern>,
  ) {}

  async create(createDto: any) {
    const created = new this.patternModel(createDto);
    return created.save();
  }

  async findAll() {
    return this.patternModel.find().exec();
  }

  async findOne(id: string) {
    return this.patternModel.findById(id).exec();
  }

  async update(id: string, updateDto: any) {
    return this.patternModel
      .findByIdAndUpdate(id, updateDto, { new: true })
      .exec();
  }

  async remove(id: string) {
    return this.patternModel.findByIdAndDelete(id).exec();
  }

  async removeMany(ids: string[]): Promise<any> {
    return this.patternModel.deleteMany({ _id: { $in: ids } }).exec();
  }

  async findByName(name: string) {
    return this.patternModel.findOne({ name }).exec();
  }
}
