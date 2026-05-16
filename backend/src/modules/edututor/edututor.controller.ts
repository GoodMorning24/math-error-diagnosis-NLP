import { Controller, Post, Body, Sse, Query, Get } from '@nestjs/common';
import { Observable, Subscriber } from 'rxjs';
import { MessageEvent } from '@nestjs/common';
import { EduTutorService, CutQuestionsResult } from './edututor.service';
import axios from 'axios';

@Controller('edututor')
export class EduTutorController {
  private readonly logger = require('@nestjs/common').Logger;

  constructor(private readonly eduTutorService: EduTutorService) {
    this.logger = new this.logger(EduTutorController.name);
  }

  @Post('cut-questions')
  async cutQuestions(
    @Body() body: { imageUrl: string },
  ): Promise<CutQuestionsResult> {
    this.logger.log(
      `POST /edututor/cut-questions - imageUrl: ${body.imageUrl}`,
    );
    return this.eduTutorService.cutQuestions(body.imageUrl);
  }

  @Sse('answer-sse')
  answerSse(
    @Query('imageUrl') imageUrl: string,
    @Query('grade') grade?: string,
    @Query('stage') stage?: string,
    @Query('subject') subject?: string,
  ): Observable<MessageEvent> {
    this.logger.log(`SSE /edututor/answer-sse - imageUrl: ${imageUrl}`);

    const config = this.eduTutorService.getAnswerSseConfig({
      imageUrl,
      grade,
      stage,
      subject,
    });

    return new Observable<MessageEvent>((subscriber) => {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => {
        this.logger.warn(`SSE timeout for image: ${imageUrl}`);
        controller.abort();
      }, 120000);

      axios
        .post(config.url, config.body, {
          headers: config.headers,
          responseType: 'stream',
          signal: controller.signal,
        })
        .then((response) => {
          const stream = response.data;

          stream.on('data', (chunk: Buffer) => {
            const lines = chunk.toString().split('\n');
            for (const line of lines) {
              const trimmedLine = line.trim();
              if (trimmedLine.startsWith('data:')) {
                try {
                  const jsonData = trimmedLine.slice(5).trim();
                  if (jsonData === '[DONE]') {
                    subscriber.next({ data: JSON.stringify({ type: 'done' }) });
                    subscriber.complete();
                    return;
                  }
                  const data = JSON.parse(jsonData);
                  subscriber.next({
                    data: JSON.stringify(data),
                  } as MessageEvent);
                } catch (e) {
                  this.logger.debug(`Failed to parse SSE data: ${trimmedLine}`);
                }
              }
            }
          });

          stream.on('end', () => {
            clearTimeout(timeoutId);
            this.logger.log(`SSE stream ended for image: ${imageUrl}`);
            subscriber.next({ data: JSON.stringify({ type: 'done' }) });
            subscriber.complete();
          });

          stream.on('error', (error) => {
            clearTimeout(timeoutId);
            this.logger.error(`SSE stream error: ${error.message}`);
            subscriber.error(error);
          });
        })
        .catch((error) => {
          clearTimeout(timeoutId);
          if (error.name === 'CanceledError') {
            this.logger.log(`SSE request canceled for image: ${imageUrl}`);
            subscriber.complete();
          } else {
            this.logger.error(`SSE request failed: ${error.message}`);
            subscriber.error(error);
          }
        });

      return () => {
        clearTimeout(timeoutId);
        controller.abort();
      };
    });
  }
}
