// A pulseira confere a Quest de Recuperação que acabou de ser feita (Fase 17, item 26). Só informa: o prêmio não muda,
// nada vai ao servidor e nada é guardado além da hora em que cada quest começou.
import { phoneHealth, usesMetric } from './phoneHealth';
import { QUEST_SECONDS, RECOVERY_QUEST_INFO, type RecoveryQuestId } from './recovery';

const DONE_KEY = 'secondbrain:recovery:done';
const AGE_KEY = 'sb-health-age';
const MINUTE = 60_000;
/** Depois disso a confirmação deixa de interessar. */
const KEEP_MS = 24 * 3_600_000;
/** Metade do que se anda em dez minutos num passo comum. */
export const WALK_STEPS = 500;
/** Queda, em bpm, que conta no suspiro. */
export const SIGH_DROP = 5;

export interface QuestSample {
  steps: number | null;
  /** `[instante em ms, batimentos por minuto]`, em ordem. */
  heart: [number, number][];
}

type Done = Partial<Record<RecoveryQuestId, number>>;

const readDone = (): Done => {
  try {
    return (JSON.parse(window.localStorage.getItem(DONE_KEY) ?? '{}') as Done) ?? {};
  } catch {
    return {};
  }
};

export function rememberDone(id: RecoveryQuestId, startedAt: number) {
  try {
    window.localStorage.setItem(DONE_KEY, JSON.stringify({ ...readDone(), [id]: startedAt }));
  } catch {
    // sem localStorage não há o que conferir depois
  }
}

/** A idade só serve para a zona 1, fica no aparelho e é opcional. */
export function readAge(): number | null {
  try {
    const age = Number(window.localStorage.getItem(AGE_KEY));
    return Number.isInteger(age) && age >= 10 && age <= 100 ? age : null;
  } catch {
    return null;
  }
}

export function saveAge(age: string) {
  try {
    if (age) window.localStorage.setItem(AGE_KEY, age);
    else window.localStorage.removeItem(AGE_KEY);
  } catch {
    // sem localStorage a zona 1 só não aparece
  }
}

const mean = (samples: [number, number][]) =>
  samples.length ? Math.round(samples.reduce((sum, [, bpm]) => sum + bpm, 0) / samples.length) : 0;

/** Zona 1: de 50% a 60% da frequência máxima estimada (220 menos a idade). */
function zoneText(bpm: number, age: number | null): string {
  if (!age) return '';
  const max = 220 - age;
  if (bpm < max * 0.5) return ', abaixo da zona 1';
  return bpm <= max * 0.6 ? ', na zona 1' : ', acima da zona 1';
}

const waiting = 'os dados da pulseira ainda não chegaram.';

function walkVerdict(start: number, sample: QuestSample, age: number | null, now: number): string {
  const end = start + QUEST_SECONDS.walk * 1000;
  const beats = sample.heart.filter(([at]) => at >= start && at <= end);
  const bpm = mean(beats);
  const heart = bpm ? ` e ${bpm} bpm em média${zoneText(bpm, age)}` : '';
  const steps = sample.steps ?? 0;
  if (steps >= WALK_STEPS) {
    return `confirmada, com ${steps.toLocaleString('pt-BR')} passos${heart}.`;
  }
  // só dá para dizer que faltou passo quando a pulseira já entregou o fim da caminhada (sem batimento, meia hora)
  const arrived = sample.heart.some(([at]) => at >= end - MINUTE) || now - end > 30 * MINUTE;
  if (!arrived) return waiting;
  return `a pulseira contou ${steps.toLocaleString('pt-BR')} passos${heart}.`;
}

function sighVerdict(start: number, sample: QuestSample): string {
  const before = sample.heart.filter(([at]) => at >= start - 2 * MINUTE && at <= start + MINUTE / 2);
  const after = sample.heart.filter(([at]) => at >= start + MINUTE && at <= start + 3 * MINUTE);
  if (!after.length) return waiting;
  if (!before.length) return 'sem batimento de antes para comparar.';
  const from = mean(before);
  const to = Math.min(...after.map(([, bpm]) => bpm));
  return from - to >= SIGH_DROP
    ? `confirmado, o coração foi de ${from} para ${to} bpm.`
    : `sem queda clara no batimento (de ${from} para ${to} bpm).`;
}

/** Uma frase por quest feita nas últimas 24 h. Vazio fora do app ou com a pulseira desligada. */
export async function checkQuests(now = Date.now()): Promise<Partial<Record<RecoveryQuestId, string>>> {
  const health = phoneHealth();
  const notes: Partial<Record<RecoveryQuestId, string>> = {};
  if (!health?.between) return notes;
  for (const [id, start] of Object.entries(readDone()) as [RecoveryQuestId, number][]) {
    if (now - start > KEEP_MS) continue;
    if (!usesMetric(id === 'walk' ? 'steps' : 'heart')) continue;
    try {
      if (!(await health.status()).on) return {};
      const walk = id === 'walk';
      const end = start + QUEST_SECONDS[id] * 1000;
      // os passos são só os da caminhada; o batimento do suspiro precisa do antes e do depois
      const sample = await health.between({
        from: new Date(walk ? start : start - 2 * MINUTE).toISOString(),
        to: new Date(Math.min(now, walk ? end : end + MINUTE)).toISOString(),
      });
      const heart = usesMetric('heart') ? sample.heart : [];
      const verdict = walk
        ? walkVerdict(start, { steps: sample.steps, heart }, readAge(), now)
        : sighVerdict(start, { steps: null, heart });
      const time = new Date(start).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
      notes[id] = `${RECOVERY_QUEST_INFO[id].name} das ${time}: ${verdict}`;
    } catch {
      // sem leitura, a quest vale do mesmo jeito
    }
  }
  return notes;
}
