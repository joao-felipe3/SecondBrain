import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { AppModule } from './app.module';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import type { NestExpressApplication } from '@nestjs/platform-express';
import * as mongoose from 'mongoose';
import { MongooseLoggerInterceptor } from './common/interceptors/mongoose-logger.interceptor';
import { configureHttp } from './common/http/configure-http';
import { assertAuthInCloud, authRequired } from './shared/auth/auth-required';
import { envFlag, envNumber } from './config/env';

async function bootstrap() {
  // antes de conectar no banco: aberta para a internet sem sessão, a API nem sobe
  assertAuthInCloud();
  // quem lê o corpo é o `configureHttp`, com limite por rota
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { bodyParser: false });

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

  configureHttp(app);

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
bootstrap().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
