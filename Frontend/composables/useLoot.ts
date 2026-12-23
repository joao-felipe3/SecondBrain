// Loot de conhecimento (Fase 6, itens 16 e 17): ao concluir uma tarefa difícil ou de marco, a guilda oferece guardar
// um pacote reutilizável (nota + passos + etiquetas), que também vira modelo. A oferta é um estado único do app.
import { ref } from 'vue';
import { useApiFetch } from './useApiFetch';
import { getUserId } from './utils/userId';
import { notify } from './ui/useNotice';
import { currentCharacter, useCharacter } from './useCharacter';
import { useSettings } from './useSettings';
import type { LootDropView } from './utils/character';

export interface Loot {
  _id: string;
  title: string;
  note: string;
  steps: string[];
  tags: string[];
  sourceTaskId: string | null;
  sourceTaskName: string;
  projectId: string | null;
  templateId: string | null;
  createdAt?: string;
  templateError?: string | null;
}

export interface LootDraft {
  title: string;
  note: string;
  steps: string[];
  tags: string[];
  sourceTaskId: string | null;
  sourceTaskName: string;
  projectId: string | null;
}

/** Dificuldade a partir da qual a conclusão oferece guardar loot. */
export const LOOT_MIN_DIFFICULTY = 3;

const offer = ref<LootDraft | null>(null);

export function resetLootState() {
  offer.value = null;
}

const idOf = (value: unknown) => (value === null || value === undefined ? '' : String(value));

/** A conclusão desta tarefa merece a oferta? Difícil (3+) ou de um marco do projeto. */
export function deservesLoot(task: Record<string, unknown> | null | undefined): boolean {
  if (!task) return false;
  return Number(task.difficult ?? 0) >= LOOT_MIN_DIFFICULTY || Boolean(task.milestoneId);
}

/** Rascunho do loot a partir da tarefa: título, descrição e os passos do checklist. */
export function draftFromTask(task: Record<string, unknown>): LootDraft {
  const checklist = Array.isArray(task.checklist) ? task.checklist : [];
  const steps = checklist
    .map((item) => (typeof item === 'string' ? item : (item as { item?: unknown })?.item))
    .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
    .map((s) => s.trim().slice(0, 80))
    .slice(0, 10);
  const project = task.project as { _id?: unknown } | string | null | undefined;
  return {
    title: String(task.name ?? '').slice(0, 80),
    note: typeof task.description === 'string' ? task.description.slice(0, 1000) : '',
    steps,
    tags: [],
    sourceTaskId: idOf(task._id ?? task.id) || null,
    sourceTaskName: String(task.name ?? '').slice(0, 120),
    projectId: (typeof project === 'object' && project ? idOf(project._id) : idOf(project)) || null,
  };
}

/** "chinês, estudo, #revisão" → ['chinês', 'estudo', 'revisão'] (o servidor limpa de novo). */
export function parseTags(text: string): string[] {
  return [
    ...new Set(
      text
        .split(/[,;]/)
        .map((t) => t.trim().replace(/^#+/, '').toLowerCase())
        .filter(Boolean),
    ),
  ].slice(0, 8);
}

/**
 * Oferece guardar loot depois de concluir a tarefa (chamado pelo store das tarefas). Só com o jogo ligado: sem
 * personagem carregado ou com o jogo desligado, não oferece nada.
 */
export type LootRarityKey = 'comum' | 'incomum' | 'raro' | 'epico' | 'lendario';

/** Tiers da biblioteca, do mais simples ao mais rico (cor de item de RPG). */
export const LOOT_RARITIES: Array<{ key: LootRarityKey; label: string; min: number }> = [
  { key: 'comum', label: 'Comum', min: 0 },
  { key: 'incomum', label: 'Incomum', min: 2 },
  { key: 'raro', label: 'Raro', min: 4 },
  { key: 'epico', label: 'Épico', min: 6 },
  { key: 'lendario', label: 'Lendário', min: 8 },
];

/**
 * Raridade de um loot pelo tanto de conhecimento que ele guarda: cada passo vale 1, a nota vale 1 (2 se for longa)
 * e as etiquetas valem meio ponto cada (até duas).
 */
export function lootRarity(loot: Pick<Loot, 'steps' | 'note' | 'tags'>) {
  const note = loot.note?.trim() ?? '';
  const weight =
    (loot.steps?.length ?? 0) +
    (note.length >= 40 ? 2 : note ? 1 : 0) +
    Math.min(loot.tags?.length ?? 0, 2) * 0.5;
  return [...LOOT_RARITIES].reverse().find((r) => weight >= r.min)!;
}

/** O emblema do card: pergaminho (receita em passos), tomo (nota longa) ou gema (o resto). */
export function lootEmblem(loot: Pick<Loot, 'steps' | 'note'>): 'scroll' | 'tome' | 'gem' {
  if ((loot.steps?.length ?? 0) >= 3) return 'scroll';
  if ((loot.note?.trim().length ?? 0) >= 60) return 'tome';
  return 'gem';
}

/** O servidor grava o butim um instante depois da conclusão: o app olha de novo algumas vezes até ele chegar. */
export const LOOT_REFRESH_DELAYS_MS = [1500, 3500, 7000];

export function offerLootFor(task: Record<string, unknown> | null | undefined) {
  // a ação de prevenção de um risco rende butim no servidor, mas não pede para guardar um modelo
  const offersModel = deservesLoot(task);
  if (!offersModel && task?.prevention !== true) return;
  const status = currentCharacter.value?.status;
  // com o butim desligado não há prêmio a esperar, nem a tela dele, de onde se guarda o modelo
  if (status !== 'active' || !useSettings().effective.value.lootDropsEnabled) return;
  if (offersModel) offer.value = draftFromTask(task as Record<string, unknown>);
  if (typeof window === 'undefined') return;
  for (const delay of LOOT_REFRESH_DELAYS_MS) {
    setTimeout(() => {
      void useCharacter()
        .fetchCharacter()
        .catch(() => undefined);
    }, delay);
  }
}

const serverMessage = (error: unknown): string | null => {
  const data = (error as { data?: { message?: unknown } })?.data;
  const message = Array.isArray(data?.message) ? data?.message[0] : data?.message;
  return typeof message === 'string' && message ? message : null;
};

export const useLoot = () => {
  const { get, post, remove } = useApiFetch();
  const base = (userId: string) => `/loot/${encodeURIComponent(userId)}`;

  const dismissOffer = () => {
    offer.value = null;
  };

  const fetchLoot = async (query: { q?: string; tag?: string } = {}, userId: string = getUserId()) => {
    const params = new URLSearchParams();
    if (query.q?.trim()) params.set('q', query.q.trim());
    if (query.tag) params.set('tag', query.tag);
    const suffix = params.toString() ? `?${params.toString()}` : '';
    try {
      return await get<Loot[]>(`${base(userId)}${suffix}`);
    } catch (error) {
      console.error('Falha ao carregar o loot:', error);
      return [];
    }
  };

  const fetchTags = async (userId: string = getUserId()) => {
    try {
      return await get<Array<{ tag: string; count: number }>>(`${base(userId)}/tags`);
    } catch {
      return [];
    }
  };

  const saveLoot = async (draft: LootDraft, userId: string = getUserId()) => {
    try {
      const saved = await post<Loot>(base(userId), {
        title: draft.title,
        note: draft.note,
        steps: draft.steps,
        tags: draft.tags,
        ...(draft.sourceTaskId ? { sourceTaskId: draft.sourceTaskId } : {}),
        ...(draft.sourceTaskName ? { sourceTaskName: draft.sourceTaskName } : {}),
        ...(draft.projectId ? { projectId: draft.projectId } : {}),
      });
      notify(
        saved.templateId
          ? `✦ Loot guardado: ${saved.title}. Também virou modelo de tarefa. ✦`
          : `✦ Loot guardado: ${saved.title}. ✦ (Não deu para criar o modelo: ${saved.templateError ?? 'limite de modelos'})`,
        'success',
      );
      return saved;
    } catch (error) {
      notify(serverMessage(error) ?? 'Não foi possível guardar o loot.', 'error');
      return null;
    }
  };

  const deleteLoot = async (id: string, userId: string = getUserId()) => {
    try {
      await remove(`${base(userId)}/${encodeURIComponent(id)}`);
      return true;
    } catch (error) {
      notify(serverMessage(error) ?? 'Não foi possível apagar o loot.', 'error');
      return false;
    }
  };

  /** A coleção de butins ganhos (do mais novo para o mais velho). */
  const fetchDrops = async (userId: string = getUserId()): Promise<LootDropView[]> => {
    try {
      return await get<LootDropView[]>(`/character/${encodeURIComponent(userId)}/loot`);
    } catch {
      return [];
    }
  };

  return { offer, dismissOffer, fetchLoot, fetchTags, fetchDrops, saveLoot, deleteLoot };
};
