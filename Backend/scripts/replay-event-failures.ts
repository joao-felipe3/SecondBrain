/**
 * Reprocessa as falhas de ouvintes guardadas em `event_failures` (Fase 7, item 1, P-04).
 *
 *   npm run events:replay              chama de novo cada ouvinte que falhou (só ele, não o evento inteiro)
 *   npm run events:replay -- --list    só lista as falhas pendentes, sem reprocessar
 *   npm run events:replay -- --limit 20
 *
 * Usa o banco de uso, o do `.env` (MONGODB_URI). Sobe o app sem HTTP, então pode rodar com o servidor no ar. Para o banco de
 * teste, rode com REAL_DATABASE=false.
 */
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../src/app.module';
import { EventFailuresService } from '../src/shared/events/event-failures.service';

function argValue(name: string): string | undefined {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

async function main(): Promise<void> {
  const listOnly = process.argv.includes('--list');
  const limit = Number(argValue('--limit')) || 100;

  process.env.REAL_DATABASE ??= 'true';
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn'] });
  try {
    const failures = app.get(EventFailuresService);
    if (listOnly) {
      const pending = await failures.pending(limit);
      console.log(`${pending.length} falha(s) pendente(s)`);
      for (const item of pending) {
        console.log(
          `- ${item.eventName} -> ${item.listener} (tentativas: ${item.attempts}) ${item.lastError?.message ?? ''}`,
        );
      }
      return;
    }
    const summary = await failures.replayPending({ limit });
    console.log(
      `Tentadas: ${summary.tried} | resolvidas: ${summary.resolved} | falharam de novo: ${summary.failed} | ` +
        `desistidas: ${summary.gaveUp} | ouvinte que não existe mais: ${summary.unknownListener}`,
    );
  } finally {
    await app.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
