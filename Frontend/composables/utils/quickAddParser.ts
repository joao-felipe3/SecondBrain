// Quick Add: lê uma frase em português e separa o que reconhece (prazo, prioridade, projeto, esforço) do nome da
// tarefa. Função pura, instantânea e sem rede: dá a prévia enquanto se digita e é o plano B quando a IA não responde.
// O "hoje" é sempre um argumento (`DayKey`). O que não reconhece fica no nome; frases como "semana que vem" ficam
// para a IA.
import { addDays, dayKey, dayToDate, dayToDeadline, type DayKey } from '~/composables/utils/dayKeys';

export type QuickAddField = 'deadline' | 'priority' | 'project' | 'effort' | 'checklist' | 'recurrence';

export interface QuickAddRecognized {
  field: QuickAddField;
  /** O pedaço do texto original que foi reconhecido (para destacar na tela). */
  text: string;
  /** Como o app entendeu, em texto curto ("Prazo 04/12"). */
  label: string;
}

export interface QuickAddParsed {
  /** O texto sem os pedaços reconhecidos, aparado e com espaços simples. */
  name: string;
  deadline: DayKey | null;
  /** 1 a 4 (mesma escala do formulário). */
  priority: number | null;
  projectId: string | null;
  pomodoros: number | null;
  /** Passos escritos com `+passo` no fim da frase. */
  checklist: string[];
  /** "toda segunda", "todo dia"...: a tarefa vira um hábito com esta regra de repetição. */
  recurrence: QuickAddRecurrence | null;
  recognized: QuickAddRecognized[];
}

export interface QuickAddProject {
  _id: string;
  name: string;
}

export interface QuickAddRecurrence {
  frequency: 'daily' | 'weekdays' | 'weekly' | 'biweekly' | 'monthly';
  interval: number;
  /** 0 = domingo ... 6 = sábado; vazio quando a regra não é de um dia da semana. */
  daysOfWeek: number[];
}

export const MAX_QUICK_POMODOROS = 12;
export const MAX_QUICK_CHECKLIST = 10;
const MAX_CHECKLIST_ITEM = 80;
const MINUTES_PER_POMODORO = 30;

/** Valores usados quando a frase não diz nada (item 4). */
export const QUICK_ADD_DEFAULTS = { priority: 2, pomodoros: 1 } as const;

// ---- texto normalizado com mapa de volta para o original (para recortar o que foi reconhecido) ----
interface Normalized {
  text: string;
  /** índice, no original, de cada caractere do texto normalizado */
  map: number[];
}

function normalizeWithMap(original: string): Normalized {
  let text = '';
  const map: number[] = [];
  for (let i = 0; i < original.length; i++) {
    const piece = original[i]!.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
    for (const ch of piece) {
      text += ch;
      map.push(i);
    }
  }
  return { text, map };
}

interface Match {
  start: number; // no texto normalizado
  end: number;
}

const WEEKDAYS: Record<string, number> = {
  domingo: 0,
  segunda: 1,
  terca: 2,
  quarta: 3,
  quinta: 4,
  sexta: 5,
  sabado: 6,
};
// "quarta parte", "segunda vez"...: ordinais, não dias da semana
const ORDINAL_NEXT =
  'parte|vez|etapa|aula|licao|fase|serie|temporada|edicao|pagina|capitulo|unidade|onda|opcao|via';

const pad = (n: number) => String(n).padStart(2, '0');
const daysInMonth = (year: number, month: number) => new Date(year, month, 0).getDate(); // month: 1..12
const isValidDate = (year: number, month: number, day: number) =>
  month >= 1 && month <= 12 && day >= 1 && day <= daysInMonth(year, month);
const keyOf = (year: number, month: number, day: number) => `${year}-${pad(month)}-${pad(day)}`;
const labelOfDay = (key: DayKey) => `Prazo ${key.slice(8, 10)}/${key.slice(5, 7)}`;

interface DateHit extends Match {
  day: DayKey;
}

/** Primeira expressão de data reconhecida, na ordem de especificidade. */
function findDate(norm: string, today: DayKey): DateHit | null {
  const t = dayToDate(today);
  const year = t.getFullYear();
  const month = t.getMonth() + 1;
  const dom = t.getDate();

  // 15/12, 15/12/2026, 15/12/26
  for (const m of norm.matchAll(/(?<![\d/])(\d{1,2})\/(\d{1,2})(?:\/(\d{4}|\d{2}))?(?![\d/])/g)) {
    const d = Number(m[1]);
    const mo = Number(m[2]);
    if (m[3]) {
      const y = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
      if (isValidDate(y, mo, d))
        return { start: m.index!, end: m.index! + m[0].length, day: keyOf(y, mo, d) };
    } else if (isValidDate(year, mo, d) || isValidDate(year + 1, mo, d)) {
      const thisYear = isValidDate(year, mo, d) ? keyOf(year, mo, d) : '';
      const day = thisYear && thisYear >= today ? thisYear : keyOf(year + 1, mo, d);
      if (isValidDate(Number(day.slice(0, 4)), mo, d))
        return { start: m.index!, end: m.index! + m[0].length, day };
    }
  }

  // em 3 dias, em 2 semanas, daqui a 3 dias
  const relative = /\b(?:em|daqui a)\s+(\d{1,3})\s+(dias?|semanas?)\b/.exec(norm);
  if (relative) {
    const n = Number(relative[1]) * (relative[2]!.startsWith('semana') ? 7 : 1);
    return { start: relative.index, end: relative.index + relative[0].length, day: addDays(today, n) };
  }

  const dayAfter = /\bdepois de amanha\b/.exec(norm);
  if (dayAfter)
    return { start: dayAfter.index, end: dayAfter.index + dayAfter[0].length, day: addDays(today, 2) };

  const tomorrow = /\bamanha\b/.exec(norm);
  if (tomorrow)
    return { start: tomorrow.index, end: tomorrow.index + tomorrow[0].length, day: addDays(today, 1) };

  const todayWord = /\bhoje\b/.exec(norm);
  if (todayWord)
    return { start: todayWord.index, end: todayWord.index + todayWord[0].length, day: today };

  // sexta, próxima sexta, sexta-feira: o próximo dia da semana depois de hoje (no próprio dia, a semana que vem)
  const weekday = new RegExp(
    `\\b(?:proxim[oa]\\s+)?(domingo|segunda|terca|quarta|quinta|sexta|sabado)(?:[- ]feira)?\\b(?!\\s+(?:${ORDINAL_NEXT})\\b)`,
  ).exec(norm);
  if (weekday) {
    const target = WEEKDAYS[weekday[1]!]!;
    const ahead = ((target - t.getDay() + 6) % 7) + 1; // 1..7
    return { start: weekday.index, end: weekday.index + weekday[0].length, day: addDays(today, ahead) };
  }

  // dia 15: o próximo dia 15 (hoje, se hoje for 15)
  const dayOfMonth = /\bdia\s+(\d{1,2})\b(?!\s*\/)/.exec(norm);
  if (dayOfMonth) {
    const d = Number(dayOfMonth[1]);
    if (d >= 1 && d <= 31) {
      let y = year;
      let mo = month;
      if (d < dom || !isValidDate(y, mo, d)) {
        do {
          mo += 1;
          if (mo > 12) {
            mo = 1;
            y += 1;
          }
        } while (!isValidDate(y, mo, d));
      }
      return {
        start: dayOfMonth.index,
        end: dayOfMonth.index + dayOfMonth[0].length,
        day: keyOf(y, mo, d),
      };
    }
  }
  return null;
}

const PRIORITY_WORDS: Record<string, number> = { baixa: 1, media: 2, alta: 3, urgente: 4 };

const WEEKDAY_INDEX: Record<string, number> = {
  domingo: 0,
  segunda: 1,
  terca: 2,
  quarta: 3,
  quinta: 4,
  sexta: 5,
  sabado: 6,
};
const WEEKDAY_NAMES = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
const RECURRENCE_LABEL: Record<QuickAddRecurrence['frequency'], string> = {
  daily: 'todo dia',
  weekdays: 'dias úteis',
  weekly: 'toda semana',
  biweekly: 'a cada 2 semanas',
  monthly: 'todo mês',
};

/** Texto curto da regra, para mostrar ("toda segunda", "todo dia"). */
export function recurrenceLabel(rule: QuickAddRecurrence): string {
  if (rule.frequency === 'weekly' && rule.daysOfWeek.length === 1)
    return `toda ${WEEKDAY_NAMES[rule.daysOfWeek[0]!]}`;
  return RECURRENCE_LABEL[rule.frequency];
}

/**
 * Repetição escrita na frase: "todo dia", "toda segunda", "dias úteis", "toda semana", "a cada 2 semanas", "todo mês".
 * "toda manhã/tarde/noite" ficam para a IA (não são uma regra de dia).
 */
function findRecurrence(norm: string): (Match & { rule: QuickAddRecurrence }) | null {
  const rules: Array<{ re: RegExp; make: (m: RegExpExecArray) => QuickAddRecurrence }> = [
    {
      re: /(?<![^\s])(?:todos?|todas?)\s+(?:(?:os|as)\s+)?(segundas?|tercas?|quartas?|quintas?|sextas?|sabados?|domingos?)(?:-feiras?)?(?![^\s,.;])/,
      make: (m) => ({
        frequency: 'weekly',
        interval: 1,
        daysOfWeek: [WEEKDAY_INDEX[m[1]!.replace(/s$/, '')]!],
      }),
    },
    {
      re: /(?<![^\s])(?:todos os dias|todo dia|diariamente)(?![^\s,.;])/,
      make: () => ({ frequency: 'daily', interval: 1, daysOfWeek: [] }),
    },
    {
      re: /(?<![^\s])(?:de segunda a sexta|dias uteis|nos dias uteis)(?![^\s,.;])/,
      make: () => ({ frequency: 'weekdays', interval: 1, daysOfWeek: [] }),
    },
    {
      re: /(?<![^\s])(?:a cada 2 semanas|de 15 em 15 dias|quinzenalmente)(?![^\s,.;])/,
      make: () => ({ frequency: 'biweekly', interval: 1, daysOfWeek: [] }),
    },
    {
      re: /(?<![^\s])(?:toda semana|todas as semanas|semanalmente)(?![^\s,.;])/,
      make: () => ({ frequency: 'weekly', interval: 1, daysOfWeek: [] }),
    },
    {
      re: /(?<![^\s])(?:todo mes|todos os meses|mensalmente)(?![^\s,.;])/,
      make: () => ({ frequency: 'monthly', interval: 1, daysOfWeek: [] }),
    },
  ];
  for (const { re, make } of rules) {
    const m = re.exec(norm);
    if (m) return { start: m.index, end: m.index + m[0].length, rule: make(m) };
  }
  return null;
}

function findPriority(norm: string): (Match & { value: number }) | null {
  const m = /(?<![^\s])!(alta|media|baixa|urgente|[1-4])(?![^\s])/.exec(norm);
  if (!m) return null;
  const value = PRIORITY_WORDS[m[1]!] ?? Number(m[1]);
  return { start: m.index, end: m.index + m[0].length, value };
}

function findProject(norm: string, projects: QuickAddProject[]): (Match & { id: string }) | null {
  const entries = projects
    .map((p) => ({ id: String(p._id), name: normalizeWithMap(String(p.name ?? '')).text.trim() }))
    .filter((p) => p.id && p.name)
    .sort((a, b) => b.name.length - a.name.length);

  for (const hash of norm.matchAll(/(?<![^\s])#/g)) {
    const rest = norm.slice(hash.index! + 1);
    // nome completo do projeto, que pode ter espaços ("#chines hsk 4")
    const full = entries.find(
      (p) =>
        rest.startsWith(p.name) && (rest.length === p.name.length || /\s/.test(rest[p.name.length]!)),
    );
    if (full) return { start: hash.index!, end: hash.index! + 1 + full.name.length, id: full.id };

    // só uma palavra ("#chines"): vale se um único projeto começa por ela; senão, se um único projeto tem
    // uma palavra que começa por ela ("Aprender Chinês" para "#chines")
    const word = /^[^\s#!]+/.exec(rest)?.[0];
    if (word) {
      const end = hash.index! + 1 + word.length;
      const byStart = entries.filter((p) => p.name.startsWith(word));
      if (byStart.length === 1) return { start: hash.index!, end, id: byStart[0]!.id };
      if (byStart.length === 0) {
        const byWord = entries.filter((p) => p.name.split(' ').some((w) => w.startsWith(word)));
        if (byWord.length === 1) return { start: hash.index!, end, id: byWord[0]!.id };
      }
    }
  }
  return null;
}

function findEffort(norm: string): (Match & { pomodoros: number }) | null {
  const clamp = (n: number) => Math.min(MAX_QUICK_POMODOROS, Math.max(1, Math.round(n)));

  const pomodoros = /(?<![\w])(\d{1,2})(?:p|\s+pomodoros?)(?![\w])/.exec(norm);
  if (pomodoros) {
    return {
      start: pomodoros.index,
      end: pomodoros.index + pomodoros[0].length,
      pomodoros: clamp(Number(pomodoros[1])),
    };
  }
  const minutes = /(?<![\w])(\d{1,3})\s*(?:min|minutos?)(?![\w])/.exec(norm);
  if (minutes) {
    return {
      start: minutes.index,
      end: minutes.index + minutes[0].length,
      pomodoros: clamp(Number(minutes[1]) / MINUTES_PER_POMODORO),
    };
  }
  const hours = /(?<![\w])(\d{1,2}(?:[.,]\d)?)\s*(?:h|horas?)(?![\w])/.exec(norm);
  // "às 15h" é horário, não esforço
  if (hours && !/\bas\s*$/.test(norm.slice(0, hours.index))) {
    const value = Number(hours[1]!.replace(',', '.'));
    return {
      start: hours.index,
      end: hours.index + hours[0].length,
      pomodoros: clamp((value * 60) / MINUTES_PER_POMODORO),
    };
  }
  return null;
}

const META_TOKEN = /^(?:!(?:alta|media|baixa|urgente|[1-4])|#\S+)$/i;

/**
 * Passos do checklist: tudo a partir do primeiro `+passo`, cada `+` abre um passo ("lavar a louça +guardar os
 * pratos +limpar a pia"). `!alta` e `#projeto` escritos depois dos passos voltam para a frase.
 */
export function splitChecklist(text: string): { sentence: string; items: string[]; section: string } {
  const start = /(?<![^\s])\+(?=\S)/.exec(text);
  if (!start) return { sentence: text, items: [], section: '' };

  const section = text.slice(start.index);
  const items: string[][] = [];
  const meta: string[] = [];
  for (const token of section.split(/\s+/).filter(Boolean)) {
    if (token.startsWith('+') && token.length > 1) items.push([token.slice(1)]);
    else if (META_TOKEN.test(token.normalize('NFD').replace(/[̀-ͯ]/g, ''))) meta.push(token);
    else if (items.length) items[items.length - 1]!.push(token);
  }
  const unique: string[] = [];
  for (const words of items) {
    const item = words.join(' ').trim().slice(0, MAX_CHECKLIST_ITEM);
    if (item && !unique.includes(item)) unique.push(item);
  }
  return {
    sentence: `${text.slice(0, start.index)} ${meta.join(' ')}`.trim(),
    items: unique.slice(0, MAX_QUICK_CHECKLIST),
    section: section.trim(),
  };
}

export function parseQuickAdd(
  text: string,
  today: DayKey,
  projects: QuickAddProject[] = [],
): QuickAddParsed {
  const { sentence, items: checklist, section } = splitChecklist(String(text ?? ''));
  const original = sentence;
  const { text: fullNorm, map } = normalizeWithMap(original);
  // a repetição sai antes: "toda segunda" não pode virar o prazo "segunda"
  const recurrence = findRecurrence(fullNorm);
  const norm = recurrence
    ? fullNorm.slice(0, recurrence.start) +
      ' '.repeat(recurrence.end - recurrence.start) +
      fullNorm.slice(recurrence.end)
    : fullNorm;

  const recognized: QuickAddRecognized[] = [];
  const cuts: Array<[number, number]> = []; // faixas do original a tirar do nome

  const take = (m: Match, field: QuickAddField, label: string) => {
    const from = map[m.start]!;
    const to = map[m.end - 1]! + 1;
    cuts.push([from, to]);
    recognized.push({ field, text: original.slice(from, to), label });
  };

  if (recurrence) take(recurrence, 'recurrence', `Repete: ${recurrenceLabel(recurrence.rule)}`);

  const date = findDate(norm, today);
  if (date) take(date, 'deadline', labelOfDay(date.day));

  const priority = findPriority(norm);
  if (priority)
    take(
      priority,
      'priority',
      `Prioridade ${['', 'baixa', 'média', 'alta', 'urgente'][priority.value]}`,
    );

  const project = findProject(norm, projects);
  if (project) {
    const name = projects.find((p) => String(p._id) === project.id)!.name;
    take(project, 'project', `Projeto ${name}`);
  }

  const effort = findEffort(norm);
  if (effort)
    take(effort, 'effort', `${effort.pomodoros} ${effort.pomodoros === 1 ? 'pomodoro' : 'pomodoros'}`);

  // tira os pedaços do original, de trás para a frente, e arruma os espaços
  let name = original;
  for (const [from, to] of cuts.sort((a, b) => b[0] - a[0]))
    name = name.slice(0, from) + ' ' + name.slice(to);
  name = name
    .replace(/\s+/g, ' ')
    .replace(/^[\s,.;:–—-]+|[\s,.;:–—-]+$/g, '')
    .trim();

  recognized.sort((a, b) => original.indexOf(a.text) - original.indexOf(b.text));
  if (checklist.length)
    recognized.push({
      field: 'checklist',
      text: section,
      label: `Checklist: ${checklist.length} ${checklist.length === 1 ? 'passo' : 'passos'}`,
    });

  return {
    name,
    deadline: date?.day ?? null,
    priority: priority?.value ?? null,
    projectId: project?.id ?? null,
    pomodoros: effort?.pomodoros ?? null,
    checklist,
    recurrence: recurrence?.rule ?? null,
    recognized,
  };
}

export interface QuickAddDefaults {
  today: DayKey;
  /** Projeto do filtro do mural, usado quando a frase não cita um. */
  projectId?: string | null;
}

/** Campos da tarefa a criar: o que a frase disse, completado com os padrões do item 4. */
export function buildQuickTask(parsed: QuickAddParsed, defaults: QuickAddDefaults) {
  return {
    name: parsed.name,
    deadline: dayToDeadline(parsed.deadline ?? defaults.today),
    priority: parsed.priority ?? QUICK_ADD_DEFAULTS.priority,
    pomodorosPlanned: parsed.pomodoros ?? QUICK_ADD_DEFAULTS.pomodoros,
    ...(parsed.checklist.length ? { checklist: parsed.checklist } : {}),
    ...((parsed.projectId ?? defaults.projectId)
      ? { project: (parsed.projectId ?? defaults.projectId) as string }
      : {}),
  };
}

/** Hoje, como dia local (atalho para quem não tem o `DayKey` à mão). */
export const todayKey = (now: Date = new Date()): DayKey => dayKey(now);
