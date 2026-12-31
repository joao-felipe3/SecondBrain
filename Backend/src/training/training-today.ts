import type { GameLedgerService } from '../gamification/services/game-ledger.service';
import { localToday } from '../gamification/services/local-today';
import { isDayKey } from '../routine/routine.util';
import { trainingMondayOf } from './training.rules';

/** Segunda-feira da semana de treino pedida; sem uma data válida, a da semana local de hoje. */
export async function trainingWeekFor(
  ledger: GameLedgerService,
  userId: string,
  dateKey?: string,
): Promise<string> {
  return trainingMondayOf(dateKey && isDayKey(dateKey) ? dateKey : await localToday(ledger, userId));
}
