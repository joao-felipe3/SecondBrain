/**
 * Cria ou troca a senha do dono, encerra todas as sessões e cancela as credenciais do Guardião (ADR-025).
 *
 *   npm run auth:password
 *
 * Grava no banco do `.env` (MONGODB_URI), o mesmo do servidor, e pode rodar com ele no ar. A senha é digitada, e não
 * passada no comando, para não ficar no histórico do terminal.
 */
import { createInterface } from 'node:readline';
import { Writable } from 'node:stream';
import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { getConnectionToken, MongooseModule } from '@nestjs/mongoose';
import type { Connection } from 'mongoose';
import { AuthModule } from '../src/shared/auth/auth.module';
import { AuthService } from '../src/shared/auth/auth.service';
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from '../src/shared/auth/password-hash';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    MongooseModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        uri: config.getOrThrow<string>('MONGODB_URI'),
        serverSelectionTimeoutMS: 8000,
        family: 4,
        retryAttempts: 1,
      }),
    }),
    AuthModule,
  ],
})
class PasswordCommandModule {}

/** Lê linhas sem mostrar o que é digitado. */
async function askHidden(labels: string[]): Promise<string[]> {
  const silent = new Writable({ write: (_chunk, _encoding, done) => done() });
  const rl = createInterface({
    input: process.stdin,
    output: silent,
    terminal: Boolean(process.stdin.isTTY),
  });
  rl.on('SIGINT', () => process.exit(130));
  const lines = rl[Symbol.asyncIterator]();
  const answers: string[] = [];
  for (const label of labels) {
    process.stdout.write(label);
    const next = await lines.next();
    process.stdout.write('\n');
    answers.push(next.done ? '' : String(next.value));
  }
  rl.close();
  return answers;
}

async function main(): Promise<void> {
  const app = await NestFactory.createApplicationContext(PasswordCommandModule, {
    logger: false,
    // sem isto o Nest encerra o processo sozinho e a mensagem do fim não aparece
    abortOnError: false,
  });
  try {
    const { host, name } = app.get<Connection>(getConnectionToken());
    console.log(`Senha do dono no banco "${name}" (${host}). O que você digitar não aparece na tela.`);
    const [password, repeated] = await askHidden([
      `Senha nova (${PASSWORD_MIN_LENGTH} caracteres ou mais): `,
      'Repita a senha: ',
    ]);
    if (password.length < PASSWORD_MIN_LENGTH || password.length > PASSWORD_MAX_LENGTH) {
      throw new Error(
        `A senha precisa ter de ${PASSWORD_MIN_LENGTH} a ${PASSWORD_MAX_LENGTH} caracteres.`,
      );
    }
    if (password !== repeated) throw new Error('As duas senhas não são iguais.');
    const { closedSessions, revokedDevices, revokedKeys } = await app
      .get(AuthService)
      .setPassword(password);
    console.log(
      `Senha gravada. Sessões encerradas: ${closedSessions}. Credenciais do Guardião canceladas: ${revokedDevices}. Chaves de fora canceladas: ${revokedKeys}.`,
    );
  } finally {
    await app.close();
  }
}

main().catch((error: unknown) => {
  console.error(`Nada foi gravado: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
});
