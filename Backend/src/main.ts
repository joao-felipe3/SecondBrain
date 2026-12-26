import { NestFactory } from '@nestjs/core';
import { Logger, type LogLevel, ValidationPipe } from '@nestjs/common';
import { AppModule } from './app.module';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import type { NestExpressApplication } from '@nestjs/platform-express';
import * as mongoose from 'mongoose';
import { MongooseLoggerInterceptor } from './common/interceptors/mongoose-logger.interceptor';
import { configureHttp } from './common/http/configure-http';
import { assertAuthInCloud, authRequired } from './shared/auth/auth-required';
import { databaseName, usesRealDatabase } from './config/database';
import { envFlag, envNumber, envString, runsBackgroundWork } from './config/env';

const logger = new Logger('Bootstrap');

async function bootstrap() {
  // antes de conectar no banco: aberta para a internet sem sessão, a API nem sobe
  assertAuthInCloud();
  // quem lê o corpo é o `configureHttp`, com limite por rota
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    bodyParser: false,
    // ao desligar, não espera os avisos ao vivo, que nunca terminam sozinhos
    forceCloseConnections: true,
    // o log de detalhe pode citar tarefas; na nuvem ele fica guardado fora do computador da pessoa
    ...(envString('NODE_ENV') === 'production'
      ? { logger: ['log', 'warn', 'error', 'fatal'] as const satisfies LogLevel[] }
      : {}),
  });
  // a hospedagem encerra com SIGTERM: fecha o banco e os temporizadores antes de sair
  app.enableShutdownHooks();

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
    logger.log('🔍 Mongoose Debug mode enabled');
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
  logger.log(`🚀 Backend running on http://localhost:${port}`);
  if (!usesRealDatabase()) {
    const name = databaseName(envString('MONGODB_URI') ?? '');
    logger.log(`Banco de teste: ${name}. Para copiar os dados do app para ele: npm run testdb:copy`);
  } else if (envString('NODE_ENV') !== 'production') {
    logger.warn('Banco de uso aberto: o que você fizer aqui vale no app.');
  }
  if (!runsBackgroundWork()) {
    logger.log(
      'Lembretes, fila e regras ficam com o servidor de uso. Para ligar aqui: BACKGROUND_WORK=true',
    );
  }
}
bootstrap().catch((error: unknown) => {
  logger.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
