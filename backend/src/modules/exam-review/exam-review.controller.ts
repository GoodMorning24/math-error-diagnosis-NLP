import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  UseInterceptors,
  UploadedFile,
  Res,
  Logger,
} from '@nestjs/common';
import { Response } from 'express';
import { FileInterceptor } from '@nestjs/platform-express';
import { ExamReviewService } from './exam-review.service';
import { CreateReviewDto } from './dto/create-review.dto';
import { UpdateReviewDto } from './dto/update-review.dto';
import { UploadImageDto } from './dto/upload-image.dto';
import { SaveSlicesDto } from './dto/save-slices.dto';
import { UpdateMarkdownDto } from './dto/update-markdown.dto';
import { UpdateSliceDto } from './dto/update-slice.dto';
import { ReorderSlicesDto } from './dto/reorder-slices.dto';

@Controller('exam-review')
export class ExamReviewController {
  private readonly logger = new Logger(ExamReviewController.name);

  constructor(private readonly examReviewService: ExamReviewService) {}

  @Post()
  async create(@Body() createReviewDto: CreateReviewDto) {
    return this.examReviewService.create(createReviewDto);
  }

  @Get()
  async findAll(@Query('page') page?: string, @Query('limit') limit?: string) {
    const pageNum = parseInt(page || '1', 10);
    const limitNum = parseInt(limit || '20', 10);
    return this.examReviewService.findAll(pageNum, limitNum);
  }

  @Get(':id')
  async findOne(
    @Param('id') id: string,
    @Query('lean') lean?: string,
  ) {
    if (lean === 'true') {
      return this.examReviewService.findOneLean(id);
    }
    return this.examReviewService.findOne(id);
  }

  @Get(':id/slices/:sliceId')
  async findSlice(
    @Param('id') id: string,
    @Param('sliceId') sliceId: string,
  ) {
    return this.examReviewService.findSlice(id, sliceId);
  }

  @Put(':id')
  async update(
    @Param('id') id: string,
    @Body() updateReviewDto: UpdateReviewDto,
  ) {
    return this.examReviewService.update(id, updateReviewDto);
  }

  @Delete(':id')
  async remove(@Param('id') id: string) {
    return this.examReviewService.remove(id);
  }

  @Get(':id/images/:imageId/blob')
  async getImageBlob(
    @Param('id') id: string,
    @Param('imageId') imageId: string,
    @Res() res: Response,
  ) {
    const { buffer, contentType } = await this.examReviewService.getImageBlob(id, imageId);
    res.setHeader('Content-Type', contentType);
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.send(buffer);
  }

  @Post('upload')
  @UseInterceptors(FileInterceptor('file'))
  async uploadFile(
    @UploadedFile() file: Express.Multer.File,
    @Body('reviewId') reviewId?: string,
  ) {
    return this.examReviewService.uploadImage(file, reviewId);
  }

  @Post(':id/images')
  async addImages(
    @Param('id') id: string,
    @Body() uploadImageDto: UploadImageDto,
  ) {
    return this.examReviewService.addImages(id, uploadImageDto);
  }

  @Delete(':id/images/:imageId')
  async removeImage(
    @Param('id') id: string,
    @Param('imageId') imageId: string,
  ) {
    return this.examReviewService.removeImage(id, imageId);
  }

  @Put(':id/images/reorder')
  async reorderImages(
    @Param('id') id: string,
    @Body('imageIds') imageIds: string[],
  ) {
    return this.examReviewService.reorderImages(id, imageIds);
  }

  @Post(':id/slices')
  async saveSlices(
    @Param('id') id: string,
    @Body() saveSlicesDto: SaveSlicesDto,
  ) {
    return this.examReviewService.saveSlices(id, saveSlicesDto);
  }

  @Put(':id/markdown')
  async updateMarkdown(
    @Param('id') id: string,
    @Body() updateMarkdownDto: UpdateMarkdownDto,
  ) {
    return this.examReviewService.updateMarkdown(id, updateMarkdownDto);
  }

  @Post(':id/recognize')
  async recognize(
    @Param('id') id: string,
    @Body()
    recognizeDto: { slices: Array<{ id: string; imageData: string }> },
  ) {
    return this.examReviewService.recognizeSlices(id, recognizeDto);
  }

  @Post(':id/recognize/stream')
  async recognizeStream(
    @Param('id') id: string,
    @Body()
    recognizeDto: { slices: Array<{ id: string; imageData: string }> },
    @Res() res: Response,
  ) {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');

    const review = await this.examReviewService.recognizeSlicesStream(
      id,
      recognizeDto,
      (chunk) => {
        res.write(`data: ${JSON.stringify({ chunk })}\n\n`);
      },
    );

    res.write(`data: ${JSON.stringify({ done: true, reviewId: (review as any)._id?.toString() })}\n\n`);
    res.end();
  }

  @Post(':id/analyze')
  async analyze(@Param('id') id: string) {
    return this.examReviewService.analyze(id);
  }

  @Get(':id/analysis')
  async getAnalysis(@Param('id') id: string) {
    return this.examReviewService.findOne(id);
  }

  @Post(':id/analyze/regenerate')
  async regenerateAnalysis(@Param('id') id: string) {
    return this.examReviewService.regenerateAnalysis(id);
  }

  @Post(':id/slices/:sliceId/recognize/stream')
  async recognizeSliceStream(
    @Param('id') id: string,
    @Param('sliceId') sliceId: string,
    @Res() res: Response,
  ) {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no'); // 禁用 nginx 缓冲
    res.flushHeaders(); // 立即发送响应头

    const abortController = new AbortController();
    let aborted = false;

    // 处理客户端断开连接
    res.on('close', () => {
      aborted = true;
      abortController.abort();
    });

    // 发送心跳以保持连接
    const heartbeat = setInterval(() => {
      if (!aborted) {
        res.write(': heartbeat\n\n');
      }
    }, 15000);

    try {
      await this.examReviewService.recognizeSingleSlice(
        id,
        sliceId,
        (chunk) => {
          if (!aborted) {
            res.write(`data: ${JSON.stringify({ chunk })}\n\n`);
          }
        },
        abortController.signal,
      );

      if (!aborted) {
        // 返回更新后的 slice 数据
        const review = await this.examReviewService.findOne(id);
        const slice = review.slices.find(s => s.id === sliceId);
        res.write(`data: ${JSON.stringify({ done: true, slice: slice || null })}\n\n`);
      }
    } catch (error) {
      if (!aborted) {
        res.write(`data: ${JSON.stringify({ error: error.message })}\n\n`);
      }
    } finally {
      clearInterval(heartbeat);
      res.end();
    }
  }

  @Put(':id/slices/reorder')
  async reorderSlices(
    @Param('id') id: string,
    @Body() reorderSlicesDto: ReorderSlicesDto,
  ) {
    const review = await this.examReviewService.reorderSlices(id, reorderSlicesDto.sliceIds);
    return { slices: review.slices };
  }

  @Put(':id/slices/:sliceId')
  async updateSlice(
    @Param('id') id: string,
    @Param('sliceId') sliceId: string,
    @Body() updateSliceDto: UpdateSliceDto,
  ) {
    return this.examReviewService.updateSlice(id, sliceId, updateSliceDto);
  }

  @Delete(':id/slices/:sliceId')
  async deleteSlice(
    @Param('id') id: string,
    @Param('sliceId') sliceId: string,
  ) {
    const review = await this.examReviewService.deleteSlice(id, sliceId);
    return { slices: review.slices };
  }

  @Post(':id/slices/:sliceId/confirm')
  async confirmSlice(
    @Param('id') id: string,
    @Param('sliceId') sliceId: string,
  ) {
    return this.examReviewService.confirmSlice(id, sliceId);
  }

  @Post(':id/slices/:sliceId/cancel')
  async cancelRecognition(
    @Param('id') id: string,
    @Param('sliceId') sliceId: string,
  ) {
    return this.examReviewService.cancelRecognition(id, sliceId);
  }

  @Post(':id/slice-images/upload')
  @UseInterceptors(FileInterceptor('file'))
  async uploadSliceImage(
    @Param('id') id: string,
    @UploadedFile() file: Express.Multer.File,
    @Body('sliceId') sliceId?: string,
  ) {
    return this.examReviewService.uploadSliceImage(id, file, sliceId);
  }
}
