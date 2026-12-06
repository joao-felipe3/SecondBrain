/**
 * Gera o documento OpenAPI do Backend em `openapi/openapi.json`, de onde o Frontend tira os tipos (Fase 7, F-02).
 *
 *   npm run openapi:export
 *
 * Sobe o Nest em modo de prévia: lê os módulos e as rotas sem criar os serviços, então não conecta ao Mongo, ao Redis
 * nem à IA. O MONGODB_URI vira um endereço inválido, só para a validação da subida passar.
 */
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

// endereço que não existe: a prévia não conecta, e mesmo que tentasse não iria ao banco de verdade do .env
process.env.MONGODB_URI = 'mongodb://preview.invalid/openapi';

async function main(): Promise<void> {
  // importado depois das variáveis: o ConfigModule valida o ambiente quando o módulo é carregado
  const { AppModule } = await import('../src/app.module');
  const app = await NestFactory.create(AppModule, { preview: true, logger: ['error'] });
  const config = new DocumentBuilder()
    .setTitle('Second Brain API')
    .setDescription('API para gerenciamento de tarefas e projetos')
    .setVersion('1.0')
    .build();
  const document = SwaggerModule.createDocument(app, config);
  const out = join(__dirname, '..', 'openapi');
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, 'openapi.json'), `${JSON.stringify(document, null, 2)}\n`);
  const routes = Object.keys(document.paths).length;
  const schemas = Object.keys(document.components?.schemas ?? {}).length;
  console.log(`openapi/openapi.json: ${routes} rotas, ${schemas} schemas`);
  await app.close();
}

void main();
