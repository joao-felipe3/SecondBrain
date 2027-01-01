// Repetição e aviso dos compromissos (Fase 17B, item 3): os textos e as opções do cartão. Quem calcula os dias é o servidor.
import { dayToDate, type DayKey } from '~/composables/utils/dayKeys';

export type RepeatUnit = 'day' | 'week' | 'month' | 'month-weekday' | 'year';

export interface CommitmentRepeat {
  unit: RepeatUnit;
  every: number;
  /** O dia do mês que deu origem à série; o servidor o preenche. */
  day?: number;
  until: DayKey | null;
}

/** Numa série, o que a mudança alcança: só o dia aberto, ou dele em diante. */
export type OccurrenceScope = 'one' | 'following';

/** O que a lista "Repete" oferece; `custom` abre o intervalo. */
export type RepeatChoice = 'none' | 'week' | 'two-weeks' | 'month' | 'month-weekday' | 'year' | 'custom';

const PRESETS: Readonly<Partial<Record<RepeatChoice, Pick<CommitmentRepeat, 'unit' | 'every'>>>> = {
  week: { unit: 'week', every: 1 },
  'two-weeks': { unit: 'week', every: 2 },
  month: { unit: 'month', every: 1 },
  'month-weekday': { unit: 'month-weekday', every: 1 },
  year: { unit: 'year', every: 1 },
};

const WEEKDAY_NAMES = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
const UNITS: Readonly<Record<Exclude<RepeatUnit, 'month-weekday'>, [one: string, many: string]>> = {
  day: ['dia', 'dias'],
  week: ['semana', 'semanas'],
  month: ['mês', 'meses'],
  year: ['ano', 'anos'],
};
const isMasculine = (weekday: number) => weekday === 0 || weekday === 6;

/** "1ª segunda", "último domingo". */
function weekdayOfMonth(date: DayKey, day: number): string {
  const weekday = dayToDate(date).getDay();
  const week = Math.ceil(day / 7);
  const place =
    week === 5
      ? isMasculine(weekday)
        ? 'último'
        : 'última'
      : `${week}${isMasculine(weekday) ? 'º' : 'ª'}`;
  return `${place} ${WEEKDAY_NAMES[weekday]}`;
}

/** O dia do mês que vale para a série: o guardado, ou o da data escolhida. */
const anchorDay = (date: DayKey, repeat?: CommitmentRepeat | null) =>
  repeat?.day ?? dayToDate(date).getDate();

export function choiceOf(repeat: CommitmentRepeat | null): RepeatChoice {
  if (!repeat) return 'none';
  const preset = Object.entries(PRESETS).find(
    ([, { unit, every }]) => unit === repeat.unit && every === repeat.every,
  );
  return (preset?.[0] as RepeatChoice | undefined) ?? 'custom';
}

export const presetOf = (choice: RepeatChoice) => PRESETS[choice] ?? null;

/** As opções da lista, com os nomes do dia escolhido. */
export function repeatChoices(date: DayKey, repeat?: CommitmentRepeat | null) {
  const day = anchorDay(date, repeat);
  return [
    { value: 'none', title: 'Não repete' },
    { value: 'week', title: 'Toda semana' },
    { value: 'two-weeks', title: 'A cada 2 semanas' },
    { value: 'month', title: `Todo mês, no dia ${day}` },
    {
      value: 'month-weekday',
      title: `Todo mês, ${isMasculine(dayToDate(date).getDay()) ? 'no' : 'na'} ${weekdayOfMonth(date, day)}`,
    },
    { value: 'year', title: 'Todo ano' },
    { value: 'custom', title: 'Outro intervalo…' },
  ] satisfies Array<{ value: RepeatChoice; title: string }>;
}

/** "Toda semana", "A cada 15 dias", "A cada 2 meses, na 1ª segunda". */
export function repeatText(repeat: CommitmentRepeat, date: DayKey): string {
  const choice = choiceOf(repeat);
  if (choice !== 'custom') {
    return repeatChoices(date, repeat).find(({ value }) => value === choice)!.title;
  }
  if (repeat.unit === 'month-weekday') {
    const where = weekdayOfMonth(date, anchorDay(date, repeat));
    return `A cada ${repeat.every} meses, ${isMasculine(dayToDate(date).getDay()) ? 'no' : 'na'} ${where}`;
  }
  const [one, many] = UNITS[repeat.unit];
  return repeat.every === 1 ? `Todo ${one}` : `A cada ${repeat.every} ${many}`;
}

const NOTICES: ReadonlyArray<{ value: number | null; title: string }> = [
  { value: null, title: 'Sem aviso' },
  { value: 0, title: 'Na hora' },
  { value: 10, title: '10 min antes' },
  { value: 30, title: '30 min antes' },
  { value: 60, title: '1 hora antes' },
  { value: 120, title: '2 horas antes' },
  { value: 1440, title: '1 dia antes' },
];
/** A sugestão de quem marca um compromisso novo. */
export const USUAL_NOTICE = 60;

/** Um valor de fora da lista continua à vista. */
export const noticeChoices = (current: number | null) =>
  NOTICES.some(({ value }) => value === current)
    ? NOTICES
    : [...NOTICES, { value: current, title: `${current} min antes` }];
