import type { GameLedgerService } from '../gamification/services/game-ledger.service';
import { localToday } from '../gamification/services/local-today';
import { isDayKey } from '../routine/routine.util';
import { mondayOfWeek } from './nutrition.rules';

export { localToday };

/** Segunda-feira da semana pedida; sem uma data válida, a da semana local de hoje. */
export async function weekStartFor(
  ledger: GameLedgerService,
  userId: string,
  dateKey?: string,
): Promise<string> {
  return mondayOfWeek(dateKey && isDayKey(dateKey) ? dateKey : await localToday(ledger, userId));
}
