import { localDayKey, normalizeTzOffset } from '../rules/game-days.util';
import type { GameLedgerService } from './game-ledger.service';

/** "Hoje" no dia local do cliente, pelo `tzOffsetMinutes` guardado no estado do personagem. */
export async function localToday(ledger: GameLedgerService, userId: string): Promise<string> {
  const { tzOffsetMinutes } = await ledger.getState(userId);
  return localDayKey(new Date(), normalizeTzOffset(tzOffsetMinutes));
}
