import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { NestExpressApplication } from '@nestjs/platform-express';
import { join } from 'path';
import * as express from 'express';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);

  // Enable ETag for HTTP cache support
  app.set('etag', 'weak');

  // Set global API prefix
  app.setGlobalPrefix('api');

  // Increase body size limit for large payloads (e.g., exams with many images)
  app.use(express.json({ limit: '50mb' }));
  app.use(express.urlencoded({ limit: '50mb', extended: true }));

  // Enable CORS
  app.enableCors({
    origin: true,
    methods: 'GET,HEAD,PUT,PATCH,POST,DELETE,OPTIONS',
    credentials: true,
  });

  // Serve static files from the uploads directory
  app.useStaticAssets(join(__dirname, '..', 'uploads'), {
    prefix: '/uploads/',
  });

  const port = process.env.PORT || 3001;
  const server = await app.listen(port);

  // Increase server timeout to 30 minutes for long-running AI tasks
  server.setTimeout(30 * 60 * 1000);

  console.log(`Application is running on: http://localhost:${port}`);
}
bootstrap();
