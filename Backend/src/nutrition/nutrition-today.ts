import { localDayKey, normalizeTzOffset } from '../gamification/rules/game-days.util';
import type { GameLedgerService } from '../gamification/services/game-ledger.service';
import { isDayKey } from '../routine/routine.util';
import { mondayOfWeek } from './nutrition.rules';

/** "Hoje" da Cozinha: o dia local do cliente, pelo `tzOffsetMinutes` guardado no estado do personagem. */
export async function localToday(ledger: GameLedgerService, userId: string): Promise<string> {
  const { tzOffsetMinutes } = await ledger.getState(userId);
  return localDayKey(new Date(), normalizeTzOffset(tzOffsetMinutes));
}

/** Segunda-feira da semana pedida; sem uma data válida, a da semana local de hoje. */
export async function weekStartFor(
  ledger: GameLedgerService,
  userId: string,
  dateKey?: string,
): Promise<string> {
  return mondayOfWeek(dateKey && isDayKey(dateKey) ? dateKey : await localToday(ledger, userId));
}
