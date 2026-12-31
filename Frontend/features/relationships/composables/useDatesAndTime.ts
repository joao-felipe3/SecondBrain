import { ref, type Ref } from 'vue';
import type {
  DateIdeaView,
  DateSuggestionsResponse,
  DateWeatherFit,
  NextWeekSpaceWarning,
  ProtectedBlockView,
} from '../dates-time.types';
import type { SafetySupportNotice } from '../relationships.types';

interface DatesTimeDeps {
  apiRequest: <T>(
    endpoint: string,
    options?: {
      method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
      body?: unknown;
      headers?: Record<string, string>;
    },
  ) => Promise<T>;
  vaultHeaders: () => Record<string, string>;
  run: <T>(fallback: string, fn: () => Promise<T>) => Promise<T | null>;
  notice: Ref<string | null>;
  safetyNotice: Ref<SafetySupportNotice | null>;
}

export function useDatesAndTime(deps: DatesTimeDeps) {
  const dateIdeas = ref<DateIdeaView[]>([]);
  const dateSuggestions = ref<DateSuggestionsResponse | null>(null);
  const protectedBlocks = ref<ProtectedBlockView[]>([]);
  const weekSpaceWarning = ref<NextWeekSpaceWarning | null>(null);

  function clearDatesAndTime() {
    dateIdeas.value = [];
    dateSuggestions.value = null;
    protectedBlocks.value = [];
    weekSpaceWarning.value = null;
  }

  async function loadDatesAndTime(personId: string) {
    const [ideasRes, blocksRes, warningRes] = await Promise.all([
      deps.apiRequest<DateIdeaView[]>(
        `/relationships/date-ideas?personId=${encodeURIComponent(personId)}`,
        { method: 'GET', headers: deps.vaultHeaders() },
      ),
      deps.apiRequest<ProtectedBlockView[]>(
        `/relationships/protected-blocks?personId=${encodeURIComponent(personId)}`,
        { method: 'GET', headers: deps.vaultHeaders() },
      ),
      deps.apiRequest<NextWeekSpaceWarning>(
        `/relationships/protected-blocks/week-warning?personId=${encodeURIComponent(personId)}`,
        { method: 'GET', headers: deps.vaultHeaders() },
      ),
    ]);
    dateIdeas.value = Array.isArray(ideasRes) ? ideasRes : [];
    protectedBlocks.value = Array.isArray(blocksRes) ? blocksRes : [];
    weekSpaceWarning.value =
      warningRes && typeof warningRes.shouldWarn === 'boolean' ? warningRes : null;
  }

  async function createDateIdea(payload: Record<string, unknown>) {
    deps.notice.value = null;
    const res = await deps.run('Não foi possível salvar a ideia de encontro.', () =>
      deps.apiRequest<{ idea: DateIdeaView; safetyNotice: SafetySupportNotice }>(
        '/relationships/date-ideas',
        { method: 'POST', headers: deps.vaultHeaders(), body: payload },
      ),
    );
    if (res) {
      dateIdeas.value = [res.idea, ...dateIdeas.value];
      if (res.safetyNotice.triggered) deps.safetyNotice.value = res.safetyNotice;
      deps.notice.value = 'Encontro adicionado ao banco cifrado.';
    }
    return res;
  }

  async function updateDateIdea(id: string, payload: Record<string, unknown>) {
    const updated = await deps.run('Não foi possível atualizar o encontro.', () =>
      deps.apiRequest<DateIdeaView>(`/relationships/date-ideas/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: deps.vaultHeaders(),
        body: payload,
      }),
    );
    if (updated) {
      dateIdeas.value = dateIdeas.value.map((d) => (d.id === updated.id ? updated : d));
    }
    return updated;
  }

  async function deleteDateIdea(id: string) {
    const res = await deps.run('Não foi possível remover a ideia de encontro.', () =>
      deps.apiRequest<{ deleted: true }>(`/relationships/date-ideas/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: deps.vaultHeaders(),
      }),
    );
    if (res) dateIdeas.value = dateIdeas.value.filter((d) => d.id !== id);
    return res;
  }

  async function fetchDateSuggestions(params: {
    personId: string;
    date?: string;
    maxBudgetBrl?: number | null;
    weather?: DateWeatherFit;
    onlyNewTogether?: boolean;
  }) {
    const qs = new URLSearchParams({ personId: params.personId });
    if (params.date) qs.set('date', params.date);
    if (typeof params.maxBudgetBrl === 'number' && Number.isFinite(params.maxBudgetBrl)) {
      qs.set('maxBudgetBrl', String(params.maxBudgetBrl));
    }
    if (params.weather && params.weather !== 'any') qs.set('weather', params.weather);
    if (params.onlyNewTogether) qs.set('onlyNewTogether', 'true');

    const res = await deps.run('Não foi possível calcular sugestões de encontro.', () =>
      deps.apiRequest<DateSuggestionsResponse>(
        `/relationships/date-ideas/suggestions?${qs.toString()}`,
        {
          method: 'GET',
          headers: deps.vaultHeaders(),
        },
      ),
    );
    if (res) dateSuggestions.value = res;
    return res;
  }

  async function createProtectedBlock(payload: Record<string, unknown>, personId: string) {
    deps.notice.value = null;
    const tzOffsetMinutes = typeof Date !== 'undefined' ? new Date().getTimezoneOffset() : 0;
    const res = await deps.run('Não foi possível agendar o tempo protegido.', () =>
      deps.apiRequest<{
        block: ProtectedBlockView;
        createdCount?: number;
        safetyNotice: SafetySupportNotice;
      }>('/relationships/protected-blocks', {
        method: 'POST',
        headers: deps.vaultHeaders(),
        body: { ...payload, tzOffsetMinutes },
      }),
    );
    if (res) {
      if (res.createdCount && res.createdCount > 1) {
        const refreshed = await deps
          .apiRequest<ProtectedBlockView[]>(
            `/relationships/protected-blocks?personId=${encodeURIComponent(personId)}`,
            { method: 'GET', headers: deps.vaultHeaders() },
          )
          .catch(() => null);
        if (Array.isArray(refreshed)) {
          protectedBlocks.value = refreshed;
        }
      } else {
        protectedBlocks.value = [...protectedBlocks.value, res.block].sort(
          (a, b) => a.date.localeCompare(b.date) || a.startMinute - b.startMinute,
        );
      }
      if (res.safetyNotice.triggered) deps.safetyNotice.value = res.safetyNotice;
      deps.notice.value =
        res.createdCount && res.createdCount > 1
          ? `${res.createdCount} ocorrências semanais do ritual reservadas como "Reservado" na rotina.`
          : 'Tempo protegido reservado na rotina como "Reservado" (Guardião e avisos de trabalho silenciados na janela).';
      void refreshWeekWarning(personId);
    }
    return res;
  }

  async function updateProtectedBlock(id: string, payload: Record<string, unknown>, personId: string) {
    const updated = await deps.run('Não foi possível atualizar o bloco protegido.', () =>
      deps.apiRequest<ProtectedBlockView>(`/relationships/protected-blocks/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: deps.vaultHeaders(),
        body: payload,
      }),
    );
    if (updated) {
      protectedBlocks.value = protectedBlocks.value.map((b) => (b.id === updated.id ? updated : b));
      void refreshWeekWarning(personId);
    }
    return updated;
  }

  async function deleteProtectedBlock(id: string, personId: string) {
    const res = await deps.run('Não foi possível remover o bloco protegido.', () =>
      deps.apiRequest<{ deleted: true }>(`/relationships/protected-blocks/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: deps.vaultHeaders(),
      }),
    );
    if (res) {
      protectedBlocks.value = protectedBlocks.value.filter((b) => b.id !== id);
      void refreshWeekWarning(personId);
    }
    return res;
  }

  async function refreshWeekWarning(personId: string) {
    const warning = await deps
      .apiRequest<NextWeekSpaceWarning>(
        `/relationships/protected-blocks/week-warning?personId=${encodeURIComponent(personId)}`,
        { method: 'GET', headers: deps.vaultHeaders() },
      )
      .catch(() => null);
    if (warning) weekSpaceWarning.value = warning;
  }

  return {
    dateIdeas,
    dateSuggestions,
    protectedBlocks,
    weekSpaceWarning,
    clearDatesAndTime,
    loadDatesAndTime,
    createDateIdea,
    updateDateIdea,
    deleteDateIdea,
    fetchDateSuggestions,
    createProtectedBlock,
    updateProtectedBlock,
    deleteProtectedBlock,
  };
}
