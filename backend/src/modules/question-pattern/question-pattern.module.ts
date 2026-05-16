import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { QuestionPatternService } from './question-pattern.service';
import { QuestionPatternController } from './question-pattern.controller';
import {
  QuestionPattern,
  QuestionPatternSchema,
} from './schemas/question-pattern.schema';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: QuestionPattern.name, schema: QuestionPatternSchema },
    ]),
  ],
  controllers: [QuestionPatternController],
  providers: [QuestionPatternService],
  exports: [QuestionPatternService, MongooseModule],
})
export class QuestionPatternModule {}
