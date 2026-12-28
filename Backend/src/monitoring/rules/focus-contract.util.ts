import type { DopamineCategoryConfig, DopamineCategoryId } from './dopamine-sources.util';
import type { PrivacyMatchType } from './signal-sanitizer.util';

// Contrato de foco do Carrasco (Fase 13, itens 12, 14, 17 e 18; ADR-019). Só existe quando a pessoa cria, sempre tem
// fim, e sair é difícil, nunca impossível.

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

export const MIN_CONTRACT_MS = 15 * MINUTE;
export const MAX_CONTRACT_MS = DAY;
/** Com quanta antecedência dá para agendar. */
export const MAX_AHEAD_MS = 14 * DAY;
/** O relógio do navegador pode estar um pouco atrás do servidor. */
export const START_TOLERANCE_MS = 5 * MINUTE;
/** Depois da espera, o pedido de saída vence: um pedido da manhã não vira saída imediata à tarde. */
export const EXIT_VALID_MS = 30 * MINUTE;
export const EXIT_WEEK_MS = 7 * DAY;
export const EXIT_PHRASE = 'Escolho sair do contrato antes da hora';

/** Como o contrato terminou antes do fim; sem isto, ele vai até `endsAt`. */
export const CONTRACT_OUTCOMES = ['cancelled', 'left-early', 'emergency'] as const;
export type ContractOutcome = (typeof CONTRACT_OUTCOMES)[number];

/** Como agir com um programa da lista durante bloqueio duro (ADR-019): nunca mata à força. */
export const CONTRACT_APP_ACTIONS = ['minimize', 'close'] as const;
export type ContractAppAction = (typeof CONTRACT_APP_ACTIONS)[number];
export const DEFAULT_CONTRACT_APP_ACTION: ContractAppAction = 'minimize';

/** `kept` e `broken`: chegou ao fim, sem ou com quebra registrada. */
export type ContractState = 'scheduled' | 'active' | 'kept' | 'broken' | ContractOutcome;

/** O que o cliente do computador ou do celular percebe. Só fica registrado: nada é impedido. */
export const BREACH_KINDS = ['client-closed', 'extension-off', 'clock-changed', 'paused'] as const;
export type BreachKind = (typeof BREACH_KINDS)[number];

export const BREACH_LABELS: Record<BreachKind, string> = {
  'client-closed': 'O Guardião foi fechado durante o contrato',
  'extension-off': 'O Guardião deixou de ver o navegador',
  'clock-changed': 'O relógio do aparelho mudou',
  paused: 'O Guardião ficou pausado',
};

/** O que o cliente manda sobre um contrato: uma quebra ou a emergência, que funciona sem rede. */
export const CONTRACT_EVENT_KINDS = [...BREACH_KINDS, 'emergency'] as const;
export type ContractEventKind = (typeof CONTRACT_EVENT_KINDS)[number];

interface ContractTimes {
  startsAt: Date;
  endsAt: Date;
  outcome: ContractOutcome | null;
  breaches: readonly unknown[];
}

export function contractState(contract: ContractTimes, now: Date): ContractState {
  if (contract.outcome) return contract.outcome;
  if (now < contract.startsAt) return 'scheduled';
  if (now < contract.endsAt) return 'active';
  return contract.breaches.length ? 'broken' : 'kept';
}

export interface ExitWindow {
  /** Quando a espera acaba e a frase passa a valer. */
  readyAt: Date;
  expiresAt: Date;
}

/** O pedido de saída em andamento, ou `null` se não há ou já venceu. */
export function exitWindow(
  contract: { exitRequestedAt: Date | null; waitMinutes: number },
  now: Date,
): ExitWindow | null {
  if (!contract.exitRequestedAt) return null;
  const readyAt = new Date(contract.exitRequestedAt.getTime() + contract.waitMinutes * MINUTE);
  const expiresAt = new Date(readyAt.getTime() + EXIT_VALID_MS);
  return now < expiresAt ? { readyAt, expiresAt } : null;
}

const plain = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

/** Acento, maiúscula e ponto não contam: o atrito é escrever a frase, não acertar o teclado. */
export const isExitPhrase = (text: string): boolean => plain(text) === plain(EXIT_PHRASE);

/** O que o cliente do computador precisa, em ms desde 1970. */
export interface ContractSyncView {
  id: string;
  startsAt: number;
  endsAt: number;
  categories: DopamineCategoryId[];
  appAction: ContractAppAction;
}

/** As listas da pessoa como estavam quando o contrato começou. */
export interface FrozenLists {
  /** Só as categorias do contrato, e todas ligadas: foi isso que ela pediu para cobrir. */
  categories: DopamineCategoryConfig[];
  ignored: Array<{ matchType: PrivacyMatchType; pattern: string }>;
}

/** Congela só o que decide a cobertura. A cota informa, então continua a de agora. */
export function withFrozen(
  categories: DopamineCategoryConfig[],
  frozen: FrozenLists | null,
): DopamineCategoryConfig[] {
  if (!frozen) return categories;
  const byId = new Map(frozen.categories.map((category) => [category.id, category]));
  return categories.map((category) => {
    const held = byId.get(category.id);
    return held ? { ...category, enabled: held.enabled, sources: held.sources } : category;
  });
}

export interface FixedAllowlistGroup {
  label: string;
  items: Array<{ matchType: PrivacyMatchType; pattern: string }>;
}

const apps = (...patterns: string[]) =>
  patterns.map((pattern) => ({ matchType: 'app' as const, pattern }));
const domains = (...patterns: string[]) =>
  patterns.map((pattern) => ({ matchType: 'domain' as const, pattern }));

/** Nunca coberto nem bloqueado por um contrato, mesmo que esteja numa lista de fontes (item 18). */
export const FIXED_ALLOWLIST: readonly FixedAllowlistGroup[] = [
  {
    label: 'Ferramentas do Windows',
    items: apps(
      'explorer.exe',
      'taskmgr.exe',
      'systemsettings.exe',
      'control.exe',
      'mmc.exe',
      'msiexec.exe',
      'lockapp.exe',
      'logonui.exe',
      'consent.exe',
      'searchhost.exe',
      'startmenuexperiencehost.exe',
      'shellexperiencehost.exe',
      'cmd.exe',
      'powershell.exe',
      'windowsterminal.exe',
      'osk.exe',
      'magnify.exe',
      'narrator.exe',
    ),
  },
  {
    label: 'Chamadas',
    items: [
      ...apps(
        'zoom.exe',
        'ms-teams.exe',
        'teams.exe',
        'webex.exe',
        'skype.exe',
        'phoneexperiencehost.exe',
      ),
      ...domains('meet.google.com', 'zoom.us', 'teams.microsoft.com', 'teams.live.com', 'webex.com'),
    ],
  },
  {
    label: 'Trabalho essencial',
    items: [
      ...apps(
        'code.exe',
        'winword.exe',
        'excel.exe',
        'powerpnt.exe',
        'outlook.exe',
        'olk.exe',
        'acrobat.exe',
        'acrord32.exe',
        'notepad.exe',
      ),
      ...domains(
        'mail.google.com',
        'calendar.google.com',
        'docs.google.com',
        'drive.google.com',
        'outlook.office.com',
        'outlook.live.com',
        'gov.br',
      ),
    ],
  },
];

export const fixedAllowlistItems = () => FIXED_ALLOWLIST.flatMap((group) => group.items);
