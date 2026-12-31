import { addDays } from '../routine/routine.util';

/** O aviso de um dia ainda vale por mais dois, se o servidor ficou desligado ou o aparelho não respondeu. */
export const NOTICE_GRACE_DAYS = 3;

type Filter = Record<string, unknown>;

export interface DueFilters {
  threads: Filter;
  gifts: Filter;
  dates: Filter;
  care: Filter;
  blocks: Filter;
}

/**
 * O que tem lembrete até `day`, sem abrir nada cifrado. Fios e presentes ficam pendentes até a pessoa cuidar deles; os
 * avisos de data, de cuidado e de reserva valem pelo dia deles. Com `after`, só conta o que venceu depois desse dia.
 */
export function dueFilters(userId: string, day: string, after?: string): DueFilters {
  const recent = { $gt: after ?? addDays(day, -NOTICE_GRACE_DAYS), $lte: day };
  const pending = after ? recent : { $ne: null, $lte: day };
  const onDays = { $elemMatch: recent };
  const mine = { userId: { $eq: userId } };
  return {
    threads: { ...mine, status: { $eq: 'open' }, remindAt: pending },
    gifts: { ...mine, status: { $in: ['idea', 'planned'] }, orderDeadlineAt: pending },
    dates: {
      ...mine,
      // as datas salvas antes de `remindDays` existir guardam só o próximo aviso
      $or: [{ remindDays: onDays }, { remindDays: { $exists: false }, nextRemindAt: recent }],
    },
    care: { ...mine, status: { $eq: 'planned' }, remindDays: onDays },
    blocks: { ...mine, status: { $eq: 'scheduled' }, remindDays: onDays },
  };
}

/** Ajuda combinada para um dia: lembra no dia e, no seguinte, pergunta se ajudou. */
export function careRemindDays(item: {
  kind: string;
  status: string;
  scheduledDate: string | null;
}): string[] {
  if (item.kind !== 'discreet_help' || item.status !== 'planned' || !item.scheduledDate) return [];
  return [item.scheduledDate, addDays(item.scheduledDate, 1)];
}

/** Quando lembrar de reservar o lugar: com a antecedência pedida, ou hoje, se ela já passou. */
export function reservationRemindDays(
  block: { date: string; needsReservation: boolean; reservationDone: boolean; leadDays: number },
  today: string,
): string[] {
  if (!block.needsReservation || block.reservationDone || block.date < today) return [];
  const day = addDays(block.date, -Math.max(1, block.leadDays));
  return [day < today ? today : day];
}
