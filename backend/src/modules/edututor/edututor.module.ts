import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { EduTutorController } from './edututor.controller';
import { EduTutorService } from './edututor.service';
import { EduTutorProvider } from './edututor.provider';

@Module({
  imports: [ConfigModule],
  controllers: [EduTutorController],
  providers: [EduTutorService, EduTutorProvider],
  exports: [EduTutorService],
})
export class EduTutorModule {}
