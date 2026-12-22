import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { AppModule } from './app.module';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import * as express from 'express';
import * as mongoose from 'mongoose';
import { MongooseLoggerInterceptor } from './common/interceptors/mongoose-logger.interceptor';
import { corsOptions } from './common/config/cors.config';
import { authRequired } from './shared/auth/auth-required';
import { envFlag, envNumber, envString } from './config/env';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { rawBody: true });

  // Enable global DTO validation & transformation
  app.useGlobalPipes(
    new ValidationPipe({
      transform: true,
      whitelist: true,
      forbidNonWhitelisted: false,
    }),
  );

  // Enable Mongoose Debug mode dynamically when requested
  if (envFlag('MONGOOSE_DEBUG')) {
    mongoose.set('debug', true);
    console.log('🔍 Mongoose Debug mode enabled');
  }

  // Register performance logger interceptor globally
  app.useGlobalInterceptors(new MongooseLoggerInterceptor());

  // Increase body size limits to support bulk task saves (e.g. /tasks/bulk)
  // Default express/json limit (100kb) is too small for dozens/hundreds of tasks.
  app.use(
    express.json({
      limit: envString('BODY_LIMIT') ?? '10mb',
      verify: (req: express.Request & { rawBody?: Buffer }, _res, buf) => {
        req.rawBody = buf;
      },
    }),
  );
  app.use(
    express.urlencoded({
      extended: true,
      limit: envString('BODY_LIMIT') ?? '10mb',
    }),
  );

  app.enableCors(corsOptions);
  // Swagger config
  const config = new DocumentBuilder()
    .setTitle('Second Brain API')
    .setDescription('API para gerenciamento de tarefas e projetos')
    .setVersion('1.0')
    .addTag('tasks') // você pode repetir esse addTag em cada controller
    .build();

  // o Swagger não passa pelo guard: com a sessão exigida, a documentação não é publicada
  if (!authRequired()) {
    const document = SwaggerModule.createDocument(app, config);
    SwaggerModule.setup('api', app, document); // http://localhost:3000/api
  }

  const port = envNumber('PORT') ?? 3000;
  await app.listen(port, '0.0.0.0');
  console.log(`🚀 Backend running on http://localhost:${port}`);
}
void bootstrap();
