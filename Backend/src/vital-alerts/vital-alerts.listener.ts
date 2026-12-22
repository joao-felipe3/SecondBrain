import { Injectable } from '@nestjs/common';
import { gameStatus } from '../gamification/rules/character-snapshot.util';
import { localDayKey, normalizeTzOffset } from '../gamification/rules/game-days.util';
import { CharacterService } from '../gamification/services/character.service';
import { GameLedgerService } from '../gamification/services/game-ledger.service';
import { FocusContractService } from '../monitoring/services/focus-contract.service';
import { InterventionEngineService } from '../monitoring/services/intervention-engine.service';
import {
  DomainEvents,
  OnDomainEvent,
  type GameRewardGrantedEvent,
  type VitalChangedEvent,
} from '../shared/events';
import { CONTRACT_HINT, VITAL_ALERT_TEXT, crossedCritical, type AlertVital } from './vital-alert.util';

/** Cria o aviso leve quando um vital fica crítico, no máximo um por vital por dia. */
@Injectable()
export class VitalAlertsListener {
  constructor(
    private readonly character: CharacterService,
    private readonly ledger: GameLedgerService,
    private readonly interventions: InterventionEngineService,
    private readonly contracts: FocusContractService,
  ) {}

  @OnDomainEvent(DomainEvents.VitalChanged)
  async onVitalChanged(event: VitalChangedEvent): Promise<void> {
    await this.alert(event.userId, event.vital, event.value - event.delta, event.value);
  }

  @OnDomainEvent(DomainEvents.GameRewardGranted)
  async onHpLost(event: GameRewardGrantedEvent): Promise<void> {
    if (event.deltas.hp >= 0) return;
    const { hp } = await this.ledger.getState(event.userId);
    await this.alert(event.userId, 'hp', hp - event.deltas.hp, hp);
  }

  async alert(
    userId: string,
    vital: AlertVital,
    before: number,
    after: number,
    now: Date = new Date(),
  ): Promise<void> {
    if (!crossedCritical(vital, before, after)) return;
    const settings = await this.character.settingsOf(userId);
    if (gameStatus(settings) !== 'active') return;
    if (settings.vitalAlertsEnabled === false || settings.silenceNotifications === true) return;
    // no Modo Gentil o HP é só do jogo e não vira aviso; Energia e Sanidade falam da pessoa
    if (settings.gentleMode === true && vital === 'hp') return;
    // zerou com o Roguelite ligado: o Recuo ao Acampamento recupera e já se anuncia
    const retreats = settings.rogueliteEnabled === true && settings.gentleMode !== true;
    if (after <= 0 && vital !== 'energy' && retreats) return;

    const state = await this.ledger.getState(userId);
    const today = localDayKey(now, normalizeTzOffset(state.tzOffsetMinutes));
    const warned = (state.extra?.vitalAlerts as Partial<Record<AlertVital, string>> | undefined) ?? {};
    if (warned[vital] === today) return;
    const { title, message } = VITAL_ALERT_TEXT[vital];
    // só sugere: quem encerra o contrato é a pessoa. A Vida é do jogo e não entra na salvaguarda
    const hint = vital !== 'hp' && (await this.contracts.isActive(userId, now)) ? CONTRACT_HINT : '';
    await this.interventions.createIntervention({
      userId,
      origin: 'vitals',
      triggerType: 'vital-critical',
      // as Quests de Recuperação devolvem Sanidade e Energia; a Vida volta com missões
      actionType: vital === 'hp' ? 'gentle-nudge' : 'suggest-recovery',
      title,
      message: message + hint,
    });
    await this.ledger.setExtra(userId, { vitalAlerts: { ...warned, [vital]: today } });
  }
}
