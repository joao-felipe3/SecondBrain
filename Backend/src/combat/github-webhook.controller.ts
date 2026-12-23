import {
  BadRequestException,
  Controller,
  Headers,
  HttpException,
  HttpStatus,
  Post,
  Req,
  UnauthorizedException,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import * as crypto from 'node:crypto';
import type { Request } from 'express';
import { envString } from '../config/env';
import { Public } from '../shared/auth/public.decorator';
import { DomainEventBus, DomainEvents, GithubActivityEvent } from '../shared/events';
import { DEFAULT_USER_ID } from '../shared/user/default-user';
import { githubActivityOf } from './rules/github-payload.util';
import { CriticalStrikeService, type CriticalStrikeResult } from './services/critical-strike.service';

export interface RawBodyRequest extends Request {
  rawBody?: Buffer;
}

export function verifyGithubHmac256(
  rawBody: Buffer | string | undefined,
  signatureHeader: string | undefined,
  secret: string | undefined,
): boolean {
  if (!secret || !rawBody || !signatureHeader) return false;
  if (!signatureHeader.startsWith('sha256=')) return false;
  const payload = typeof rawBody === 'string' ? Buffer.from(rawBody, 'utf8') : rawBody;
  const expected = `sha256=${crypto.createHmac('sha256', secret).update(payload).digest('hex')}`;
  const expectedBuf = Buffer.from(expected, 'utf8');
  const receivedBuf = Buffer.from(signatureHeader, 'utf8');
  if (expectedBuf.length !== receivedBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, receivedBuf);
}

@ApiTags('webhooks')
@Public() // confere a própria assinatura
@Controller('webhooks')
export class GithubWebhookController {
  private readonly rateHits = new Map<string, number[]>();

  constructor(
    private readonly criticalStrike: CriticalStrikeService,
    private readonly events: DomainEventBus,
  ) {}

  private enforceRateLimit(key: string, maxPerMinute = 60): void {
    const now = Date.now();
    const cutoff = now - 60_000;
    const prev = (this.rateHits.get(key) ?? []).filter((t) => t > cutoff);
    if (prev.length >= maxPerMinute) {
      throw new HttpException(
        'Limite de requisições do webhook GitHub atingido.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    prev.push(now);
    this.rateHits.set(key, prev);
  }

  @Post('github')
  async handleGithubPush(
    @Req() req: RawBodyRequest,
    @Headers('x-hub-signature-256') signature: string | undefined,
    @Headers('x-github-delivery') deliveryId: string | undefined,
    @Headers('x-github-event') eventName: string | undefined,
  ): Promise<CriticalStrikeResult | { ignored: boolean; event?: string }> {
    this.enforceRateLimit(req.ip || 'github-webhook');
    const secret = envString('GITHUB_WEBHOOK_SECRET');
    const raw = req.rawBody ?? (req.body ? JSON.stringify(req.body) : undefined);
    if (!verifyGithubHmac256(raw, signature, secret)) {
      throw new UnauthorizedException('Assinatura GitHub inválida ou ausente.');
    }

    // o progresso (Fase 15A) corre à parte: só o `push` dá o Golpe Crítico
    const activity = githubActivityOf(eventName || 'push', req.body);
    if (activity) {
      this.events.publish(
        DomainEvents.GithubActivity,
        new GithubActivityEvent(DEFAULT_USER_ID, activity),
      );
    }

    if (eventName && eventName !== 'push') {
      return { ignored: activity === null, event: eventName };
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const repoObj = (body.repository ?? {}) as Record<string, unknown>;
    const repoFullName = typeof repoObj.full_name === 'string' ? repoObj.full_name : '';
    const commitSha = typeof body.after === 'string' ? body.after : '';
    if (!repoFullName || !commitSha) {
      throw new BadRequestException('Payload GitHub sem repository.full_name ou after.');
    }

    const headCommit = (body.head_commit ?? {}) as Record<string, unknown>;
    const branch = typeof body.ref === 'string' ? body.ref.replace(/^refs\/heads\//, '') : '';
    const commitMessage = typeof headCommit.message === 'string' ? headCommit.message : '';

    return this.criticalStrike.triggerGithubPush({
      repoFullName,
      deliveryId,
      commitSha,
      branch,
      commitMessage,
    });
  }
}
