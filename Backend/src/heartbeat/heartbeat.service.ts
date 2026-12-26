import { Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy } from '@nestjs/common';
import { InjectConnection } from '@nestjs/mongoose';
import { type Connection, ConnectionStates } from 'mongoose';
import { serverErrorsSince } from '../common/http/server-errors';
import { envString, runsBackgroundWork } from '../config/env';

const EVERY_MS = 2 * 60_000;
const TIMEOUT_MS = 10_000;
/** Um erro solto não vira e-mail. */
const ERRORS_BEFORE_ALERT = 3;
const WINDOW_MINUTES = 15;
const ROUTES_SHOWN = 5;

/** O texto do erro traz o endereço, que é secreto: só o código dele vai para o log. */
function codeOf(error: unknown): string {
  const { cause, name } = error as { cause?: { code?: string }; name?: string };
  return cause?.code ?? name ?? 'erro';
}

/**
 * Sinal de vida para um serviço de fora, como o Healthchecks.io (Fase 17, item 41). Quem avisa a pessoa é ele, quando o
 * sinal para: um servidor desligado, travado ou sem internet não teria como avisar. Um problema com o app de pé vai em
 * `/fail`. O primeiro sinal espera a primeira volta: quem cai logo ao subir não parece que está bem.
 */
@Injectable()
export class HeartbeatService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger('Aviso de queda');
  private timer: ReturnType<typeof setInterval> | null = null;
  private lastResult: string | null = null;

  constructor(@InjectConnection() private readonly connection: Connection) {}

  onApplicationBootstrap(): void {
    if (!runsBackgroundWork() || !envString('HEARTBEAT_URL')) return;
    this.timer = setInterval(() => void this.beat(), EVERY_MS);
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  async beat(now: number = Date.now()): Promise<void> {
    const url = envString('HEARTBEAT_URL')?.replace(/\/+$/, '');
    if (!url) return;
    const problem = this.problemAt(now);
    try {
      const response = await fetch(problem ? `${url}/fail` : url, {
        method: 'POST',
        body: problem ?? 'Tudo certo.',
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      // o Healthchecks responde 200 também para um endereço que não existe
      const known = response.ok && !(await response.text()).includes('not found');
      this.report(known ? 'ligado' : `endereço recusado (${response.status}); confira HEARTBEAT_URL`);
    } catch (error) {
      this.report(`o sinal não saiu (${codeOf(error)})`);
    }
  }

  private problemAt(now: number): string | null {
    if (this.connection.readyState !== ConnectionStates.connected) return 'Sem conexão com o banco.';
    const errors = serverErrorsSince(now - WINDOW_MINUTES * 60_000);
    if (errors.length < ERRORS_BEFORE_ALERT) return null;
    const routes = [...new Set(errors)].slice(0, ROUTES_SHOWN).join(', ');
    return `${errors.length} erros em ${WINDOW_MINUTES} minutos: ${routes}`;
  }

  /** Só quando muda: sem internet, seriam 30 linhas iguais por hora. */
  private report(result: string): void {
    if (result === this.lastResult) return;
    this.lastResult = result;
    this.logger[result === 'ligado' ? 'log' : 'warn'](result);
  }
}
