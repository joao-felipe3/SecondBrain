import { ValidationPipe } from '@nestjs/common';
import { getConnectionToken } from '@nestjs/mongoose';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { MongoMemoryServer } from 'mongodb-memory-server';
import type { Connection } from 'mongoose';
// sem esModuleInterop no tsconfig: o import padrão do supertest vira undefined
// eslint-disable-next-line @typescript-eslint/no-require-imports -- ver o comentário acima
import request = require('supertest');
import { GeminiExecutorService } from '../../../src/ai/services/core/gemini-executor.service';
import { configureHttp } from '../../../src/common/http/configure-http';

/** IA fora do ar: cada recurso segue pelo caminho que tem para quando ela não responde. */
const offline = () => Promise.reject(new Error('IA desligada nos testes de ponta a ponta'));
const offlineAi = {
  generateContent: offline,
  generateEmbedding: offline,
  embedText: offline,
  searchGrounded: offline,
  countTokens: offline,
};

export interface E2eApp {
  app: NestExpressApplication;
  http: ReturnType<typeof request>;
  /** um projeto pronto: a criação de tarefa recusa projeto que não existe */
  createProject: (name?: string, extra?: Record<string, unknown>) => Promise<string>;
  stop: () => Promise<void>;
}

/** O app inteiro, montado como no `main.ts`, com um banco em memória que some no fim. */
export async function startE2eApp(): Promise<E2eApp> {
  const mongo = await MongoMemoryServer.create();
  process.env.MONGODB_URI = mongo.getUri('e2e');
  // só agora: o módulo lê o ambiente ao ser carregado
  const { AppModule } = await import('../../../src/app.module');
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(GeminiExecutorService)
    .useValue(offlineAi)
    .compile();
  const app = moduleRef.createNestApplication<NestExpressApplication>({
    bodyParser: false,
    forceCloseConnections: true,
  });
  app.useGlobalPipes(new ValidationPipe({ transform: true, whitelist: true }));
  configureHttp(app);
  await app.init();
  // os índices únicos precisam existir antes dos testes de duplicata
  const connection = app.get<Connection>(getConnectionToken());
  await Promise.all(Object.values(connection.models).map((model) => model.init()));

  const http = request(app.getHttpServer());
  return {
    app,
    http,
    createProject: async (name = 'Projeto E2E', extra = {}) => {
      const { body } = await http
        .post('/projects')
        .send({
          name,
          description: 'Projeto dos testes de ponta a ponta',
          status: 'active',
          color: '#3366ff',
          longTermGoal: 'Longo',
          midTermGoal: 'Médio',
          shortTermGoal: 'Curto',
          plannedHours: 100,
          startDate: new Date(),
          deadline: new Date(Date.now() + 90 * 86_400_000),
          ...extra,
        })
        .expect(201);
      return String((body as { _id: string })._id);
    },
    stop: async () => {
      await app.close();
      await mongo.stop();
    },
  };
}
