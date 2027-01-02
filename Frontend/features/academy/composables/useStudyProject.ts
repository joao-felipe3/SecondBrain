import { ref, watch, type Ref } from 'vue';
import { apiErrorMessage, useApi, type ApiResult } from '~/composables/api';
import { useApiFetch } from '~/composables/useApiFetch';
import {
  formatStudyDuration,
  type StartStudyProjectPayload,
  type StudyProject,
  type StudyTrack,
  type TrackProject,
} from '../academy.types';
import { refreshStudyLinks } from './useStudyLinks';

/** O projeto de estudo visto da página do projeto (Fase 18, itens 26 a 28). */
export function useStudyProject(projectId: Ref<string>) {
  const study = ref<StudyProject | null>(null);
  const busy = ref(false);
  const error = ref('');
  let asked = 0;

  const base = () => `/academy/projects/${projectId.value}`;
  const take = (data: unknown) => {
    const view = data as StudyProject | null;
    study.value = view?.state ? view : null;
  };

  /** Sem resposta, o painel só não aparece: a página do projeto não depende da Academia. */
  async function load() {
    const sequence = ++asked;
    if (!projectId.value) return take(null);
    const { data, error: failed } = await useApi(base()).get();
    if (sequence === asked) take(failed ? null : data);
  }

  async function run(request: Promise<ApiResult<unknown>>, fallback: string): Promise<boolean> {
    busy.value = true;
    error.value = '';
    try {
      const { data, error: failed } = await request;
      if (failed) {
        error.value = apiErrorMessage(failed, fallback);
        return false;
      }
      asked += 1;
      take(data);
      // as tarefas ganham ou perdem o botão de estudar
      void refreshStudyLinks();
      return true;
    } finally {
      busy.value = false;
    }
  }

  const start = (payload: StartStudyProjectPayload) =>
    run(useApi(`${base()}/track`).post(payload), 'Não foi possível criar a trilha agora.');
  const release = () =>
    run(useApi(`${base()}/track`).remove(), 'Não foi possível soltar a trilha agora.');
  const decline = () =>
    run(useApi(`${base()}/decline`).post({}), 'Não foi possível guardar a resposta agora.');
  const bringBack = () =>
    run(useApi(`${base()}/bring-back`).post({}), 'Não foi possível trazer de volta agora.');

  /** O projeto mudou enquanto a pessoa olhava: a lista nova aparece com o aviso, e nada foi aplicado. */
  async function sync(): Promise<boolean> {
    const fingerprint = study.value?.sync.fingerprint;
    if (!fingerprint) return false;
    const ok = await run(
      useApi(`${base()}/sync`).post({ fingerprint }),
      'Não foi possível atualizar a trilha agora.',
    );
    if (!ok) await load();
    return ok;
  }

  return { study, busy, error, load, start, sync, release, decline, bringBack };
}

/** O projeto ligado à trilha aberta, visto da Academia: prazo, tempo por módulo e materiais. */
export function useTrackProject(track: Ref<StudyTrack | null>) {
  const { get } = useApiFetch();
  const trackProject = ref<TrackProject | null>(null);
  let asked = 0;

  async function reload() {
    const sequence = ++asked;
    const current = track.value;
    if (!current?.projectId) {
      trackProject.value = null;
      return;
    }
    try {
      const info = await get<TrackProject>(`/academy/tracks/${current.id}/project`);
      if (sequence === asked) trackProject.value = info?.project ? info : null;
    } catch {
      // a trilha funciona sem os dados do projeto
      if (sequence === asked) trackProject.value = null;
    }
  }

  watch(
    () => [track.value?.id, track.value?.projectId, track.value?.updatedAt] as const,
    ([id], before) => {
      if (id !== before?.[0]) trackProject.value = null;
      void reload();
    },
    { immediate: true },
  );

  return { trackProject, reload };
}

export interface SyncGroup {
  title: string;
  rows: { id: string; title: string; note: string }[];
}

/** O que muda na trilha, em grupos de linhas para conferir antes de aplicar. */
export function syncGroups({ add, link, change, drop }: StudyProject['sync']): SyncGroup[] {
  const groups: SyncGroup[] = [
    {
      title: 'Entram na trilha',
      rows: add.map((unit) => ({
        id: unit.key,
        title: unit.title,
        note: [formatStudyDuration(unit.minutes), unit.done ? 'já concluído' : ''],
      })),
    },
    {
      title: 'Já estão na trilha e passam a acompanhar o projeto',
      rows: link.map((item) => ({
        id: item.moduleId,
        title: item.title,
        note: [item.reopens ? 'reabre, porque a tarefa está aberta' : ''],
      })),
    },
    {
      title: 'Mudam',
      rows: change.map((item) => ({
        id: item.moduleId,
        title: item.title,
        note: [
          item.newTitle ? `vira “${item.newTitle}”` : '',
          item.minutes ? formatStudyDuration(item.minutes) : '',
          item.done === true ? 'conclui' : item.done === false ? 'reabre' : '',
        ],
      })),
    },
    {
      title: 'Saíram do projeto',
      rows: drop.map((item) => ({
        id: item.moduleId,
        title: item.title,
        note: [item.keeps ? 'fica na trilha, porque tem estudo' : 'sai, ainda sem estudo'],
      })),
    },
  ].map(({ title, rows }) => ({
    title,
    rows: rows.map((row) => ({ ...row, note: row.note.filter(Boolean).join(' · ') })),
  }));
  return groups.filter(({ rows }) => rows.length);
}
