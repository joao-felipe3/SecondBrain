/**
 * Bem-estar do jogador -> parâmetros do corpo do herói (protótipo, tier aprendiz).
 *
 * Os registros (peso, exercício, energia) ficam SÓ no navegador (`stores/wellbeing.ts`): o backend não tem
 * login, então dados de saúde não vão para o servidor. Aqui só há contas puras, testáveis sem navegador.
 *
 * - `massa` (0..1): o corpo fica mais pesado conforme a média de peso dos últimos 7 dias passa da linha de
 *   base. +10% da base = corpo pesado inteiro. Só engorda: abaixo da base fica no corpo do desenho.
 * - `energia` (0..1): o último registro de energia, voltando aos poucos ao neutro (0,6) em 12 horas.
 * - `cansaco` e `animo` saem da energia e mandam na postura, nos olhos e nos gestos do boneco.
 */

export type WellbeingKind = 'weight' | 'exercise' | 'energy';

export interface WellbeingEntry {
  id: string;
  /** instante do registro (ms desde 1970) */
  at: number;
  kind: WellbeingKind;
  /** peso em kg, minutos de exercício ou energia 0..100 */
  value: number;
  activity?: string;
  /**
   * De onde veio o registro de energia. Hoje só `manual` (os níveis da ficha); a Fase 14 traz `health` (HRV e sono
   * do celular) para o mesmo campo, sem mudar a conta da energia.
   */
  source?: EnergySource;
}

export type EnergySource = 'manual' | 'health';

/** Os níveis de energia da ficha: o valor gravado (0..100) e o nome que o jogador vê. */
export interface EnergyLevel {
  value: number;
  label: string;
  /** o que o nível quer dizer, para o tooltip */
  hint: string;
}
export const ENERGY_LEVELS: readonly EnergyLevel[] = [
  { value: 10, label: 'Esgotado', hint: 'Sem reserva: só o essencial e descanso.' },
  { value: 30, label: 'Cansado', hint: 'Pouca energia: tarefas leves e curtas.' },
  { value: 55, label: 'Estável', hint: 'Normal: o ritmo de sempre.' },
  { value: 75, label: 'Disposto', hint: 'Boa energia: dá para tarefas médias.' },
  { value: 95, label: 'Pleno', hint: 'No auge: hora das tarefas pesadas.' },
];

export interface WellbeingSettings {
  /** o corpo do herói segue os registros (opcional; desligado, `massa` fica 0) */
  bodyFollowsLogs: boolean;
  /** peso de referência; sem ele vale a primeira pesagem */
  baselineKg?: number;
}

export interface HeroBodyParams {
  massa: number;
  cansaco: number;
  animo: number;
}

const DAY_MS = 24 * 60 * 60 * 1000;
/** energia sem registro recente */
export const NEUTRAL_ENERGY = 0.6;
/** horas para um registro de energia voltar ao neutro */
export const ENERGY_FADE_HOURS = 12;
/** fração da base que leva `massa` de 0 a 1 */
export const FULL_HEAVY_FRACTION = 0.1;

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

const byTime = (a: WellbeingEntry, b: WellbeingEntry) => a.at - b.at;
const ofKind = (entries: WellbeingEntry[], kind: WellbeingKind) =>
  entries.filter((e) => e.kind === kind && Number.isFinite(e.value)).sort(byTime);

/** Peso de referência: o configurado ou a primeira pesagem; `null` sem nenhum dos dois. */
export function baselineKg(
  entries: WellbeingEntry[],
  settings: Pick<WellbeingSettings, 'baselineKg'>,
): number | null {
  if (settings.baselineKg && settings.baselineKg > 0) return settings.baselineKg;
  return ofKind(entries, 'weight')[0]?.value ?? null;
}

/**
 * Média das pesagens dos últimos 7 dias (uma pesagem fora da curva não muda o corpo de um dia para o outro).
 * Sem pesagem na semana, vale a última: o corpo não "volta" só porque a balança ficou de lado.
 */
export function weightAvg7d(entries: WellbeingEntry[], now: number): number | null {
  const weights = ofKind(entries, 'weight').filter((e) => e.at <= now);
  if (!weights.length) return null;
  const week = weights.filter((e) => e.at > now - 7 * DAY_MS);
  if (!week.length) return weights[weights.length - 1]!.value;
  return week.reduce((s, e) => s + e.value, 0) / week.length;
}

/** `massa` a partir da média e da base: 0 na base (ou abaixo), 1 em +10%. */
export function massaFrom(avgKg: number | null, baseKg: number | null): number {
  if (!avgKg || !baseKg || baseKg <= 0) return 0;
  return clamp01((avgKg - baseKg) / (FULL_HEAVY_FRACTION * baseKg));
}

/** Energia agora (0..1): o último registro, indo em linha reta até o neutro em 12 horas. */
export function energiaNow(entries: WellbeingEntry[], now: number): number {
  const last = ofKind(entries, 'energy')
    .filter((e) => e.at <= now)
    .pop();
  if (!last) return NEUTRAL_ENERGY;
  const logged = clamp01(last.value / 100);
  const fade = clamp01((now - last.at) / (ENERGY_FADE_HOURS * 60 * 60 * 1000));
  return logged + (NEUTRAL_ENERGY - logged) * fade;
}

/** O nível mais próximo de um valor 0..100 (a energia vinda de fora da ficha também cai num nível). */
export function energyLevelOf(value: number): EnergyLevel {
  return ENERGY_LEVELS.reduce((best, lv) =>
    Math.abs(lv.value - value) < Math.abs(best.value - value) ? lv : best,
  );
}

/** O último registro de energia até `now`, ou `null`. */
export function latestEnergy(entries: WellbeingEntry[], now: number): WellbeingEntry | null {
  return (
    ofKind(entries, 'energy')
      .filter((e) => e.at <= now)
      .pop() ?? null
  );
}

export interface EnergyDay {
  /** início do dia (hora local) */
  start: number;
  /** média dos registros do dia (0..100), ou `null` sem registro */
  value: number | null;
  level: EnergyLevel | null;
}

/** A energia dos últimos `days` dias (o mais antigo primeiro, hoje por último), para o histórico da ficha. */
export function energyWeek(entries: WellbeingEntry[], now: number, days = 7): EnergyDay[] {
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  const energy = ofKind(entries, 'energy');
  const out: EnergyDay[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const startDate = new Date(today);
    startDate.setDate(today.getDate() - i);
    const endDate = new Date(startDate);
    endDate.setDate(startDate.getDate() + 1);
    const day = energy.filter(
      (e) => e.at >= startDate.getTime() && e.at < endDate.getTime() && e.at <= now,
    );
    const value = day.length ? day.reduce((s, e) => s + e.value, 0) / day.length : null;
    out.push({ start: startDate.getTime(), value, level: value === null ? null : energyLevelOf(value) });
  }
  return out;
}

/** Parte do dia de um instante, para a Fase 14 cruzar energia com horário (cronotipo). */
export function dayPart(at: number): 'madrugada' | 'manhã' | 'tarde' | 'noite' {
  const h = new Date(at).getHours();
  return h < 6 ? 'madrugada' : h < 12 ? 'manhã' : h < 18 ? 'tarde' : 'noite';
}

/** Minutos de exercício nos últimos 7 dias. */
export function exerciseMinutes7d(entries: WellbeingEntry[], now: number): number {
  return ofKind(entries, 'exercise')
    .filter((e) => e.at <= now && e.at > now - 7 * DAY_MS)
    .reduce((s, e) => s + Math.max(0, e.value), 0);
}

/** Cansaço (0..1): começa abaixo de 45% de energia e é total em 10%. */
export function cansacoFrom(energia: number): number {
  return clamp01((0.45 - energia) / 0.35);
}

/** Ânimo (0..1): começa acima de 65% de energia e é total em 95%. */
export function animoFrom(energia: number): number {
  return clamp01((energia - 0.65) / 0.3);
}

/** Parâmetros do boneco do herói a partir de massa e energia. */
export function heroBodyParams(massa: number, energia: number): HeroBodyParams {
  return { massa: clamp01(massa), cansaco: cansacoFrom(energia), animo: animoFrom(energia) };
}
