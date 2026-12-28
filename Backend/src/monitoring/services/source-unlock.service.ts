import { BadRequestException, Injectable } from '@nestjs/common';
import { RewardPassesService, type PassesView } from '../../gamification/services/reward-passes.service';
import {
  SourceLockService,
  type LockState,
  type UpdateLockInput,
} from '../../gamification/services/source-lock.service';
import type { LockWindow } from '../../gamification/rules/source-lock.util';
import { TaskRepository } from '../../tasks/repositories/task.repository';
import { FocusContractService } from './focus-contract.service';
import { GuardianFocusService } from './guardian-focus.service';
import { GuardianConfigService } from './guardian-config.service';

/** O Guardião sincroniza a cada 30 s; mais que isto sem notícia, ele não está aberto. */
const GUARDIAN_ALIVE_MS = 2 * 60_000;

export interface SourceLockView extends LockState, PassesView {
  /** O que está segurando os passes agora: foco ou contrato. */
  heldBy: 'focus' | 'contract' | null;
  /** O Guardião deste computador deu sinal há pouco? Sem ele, nada é trancado (RF18). */
  guardian: { connected: boolean } & GuardianPresence;
}

/** O que o Guardião conta de si na sincronização. */
export interface GuardianPresence {
  extension: boolean | null;
  paused: boolean;
}

/** O que o cliente do computador precisa para trancar e abrir, com ou sem rede. */
export interface SourceLockSync {
  windows: LockWindow[];
  sources: LockState['sources'];
  passes: PassesView['passes'];
  studyChannels: string[];
  freeAvailable: boolean;
  /** A tarefa em andamento, para a tela da trava lembrar dela fora do cronômetro (RF7). */
  task: string | null;
}

/** Junta a trava e os passes com o que só o Guardião sabe: a sessão de foco e o contrato, que ganham do passe. */
@Injectable()
export class SourceUnlockService {
  /** Só na memória: depois de reiniciar o servidor, a próxima sincronização responde. */
  private readonly seen = new Map<string, { at: number } & GuardianPresence>();

  constructor(
    private readonly lock: SourceLockService,
    private readonly passes: RewardPassesService,
    private readonly focus: GuardianFocusService,
    private readonly contracts: FocusContractService,
    private readonly tasks: TaskRepository,
    private readonly guardianConfig: GuardianConfigService,
  ) {}

  /** Quem segura os passes agora. Um contrato agendado começa sozinho, então o relógio é acertado aqui. */
  private async holder(userId: string, now: Date): Promise<SourceLockView['heldBy']> {
    const [focus, contract] = await Promise.all([
      this.focus.current(userId, now),
      this.contracts.forGuardian(userId, now),
    ]);
    if (contract && contract.startsAt <= now.getTime()) {
      await this.passes.hold(userId, new Date(contract.startsAt));
      return 'contract';
    }
    return focus?.phase === 'focus' ? 'focus' : null;
  }

  async view(userId: string, now: Date = new Date()): Promise<SourceLockView> {
    const heldBy = await this.holder(userId, now);
    const [state, passes] = await Promise.all([
      this.lock.state(userId, now),
      this.passes.overview(userId, now),
    ]);
    const seen = this.seen.get(userId);
    const connected = seen !== undefined && now.getTime() - seen.at < GUARDIAN_ALIVE_MS;
    return {
      ...state,
      ...passes,
      heldBy,
      guardian: {
        connected,
        extension: connected ? seen.extension : null,
        paused: connected && seen.paused,
      },
    };
  }

  async forGuardian(
    userId: string,
    presence: GuardianPresence | null,
    now: Date = new Date(),
  ): Promise<SourceLockSync | null> {
    if (presence) this.seen.set(userId, { at: now.getTime(), ...presence });
    const [{ windows, sources, passes, freeAvailable }, { studyChannels }] = await Promise.all([
      this.view(userId, now),
      this.guardianConfig.get(userId),
    ]);
    if (!windows.length) return null;
    const [doing] = await this.tasks.find(
      { status: 'doing', concluded: false, shelved: false },
      { sort: [['statusUpdatedAt', -1]], limit: 1 },
    );
    return { windows, sources, passes, studyChannels, freeAvailable, task: doing?.name ?? null };
  }

  async update(userId: string, input: UpdateLockInput): Promise<SourceLockView> {
    await this.lock.update(userId, input);
    return this.view(userId);
  }

  private async assertNotHeld(userId: string): Promise<void> {
    const heldBy = await this.holder(userId, new Date());
    if (heldBy) {
      throw new BadRequestException(
        heldBy === 'focus'
          ? 'Há uma sessão de foco rodando. O passe fica guardado até ela acabar.'
          : 'Há um contrato de foco valendo. O passe fica guardado até ele acabar.',
      );
    }
  }

  async start(userId: string, passId: string): Promise<SourceLockView> {
    await this.assertNotHeld(userId);
    await this.passes.start(userId, passId);
    return this.view(userId);
  }

  async startFree(userId: string, rewardId: string): Promise<SourceLockView> {
    await this.assertNotHeld(userId);
    await this.passes.startFree(userId, rewardId);
    return this.view(userId);
  }

  async release(
    userId: string,
    kind: 'emergency' | 'wellbeing',
    input: { reason?: string; occurredAt?: Date },
  ): Promise<SourceLockView> {
    await this.lock.release(userId, { kind, reason: input.reason, at: input.occurredAt });
    return this.view(userId);
  }

  /** A sessão de foco começou: o passe para e guarda o que falta (RF14). */
  onFocus(userId: string): Promise<void> {
    return this.passes.hold(userId);
  }
}
