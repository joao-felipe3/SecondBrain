import { ref, type Ref } from 'vue';
import type {
  RelationshipPersonItem,
  ResearchExecutionResult,
  ResearchKind,
  ResearchPreviewResult,
  ThoughtOfYouSuggestion,
} from '../relationships.types';

interface PeopleResearchDeps {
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
  people: Ref<RelationshipPersonItem[]>;
}

export function usePeopleAndResearch(deps: PeopleResearchDeps) {
  const thoughtOfYou = ref<ThoughtOfYouSuggestion[]>([]);
  const researchPreview = ref<ResearchPreviewResult | null>(null);
  const researchResult = ref<ResearchExecutionResult | null>(null);

  function clearPeopleAndResearch() {
    thoughtOfYou.value = [];
    researchPreview.value = null;
    researchResult.value = null;
  }

  async function loadThoughtOfYou() {
    const res = await deps
      .apiRequest<ThoughtOfYouSuggestion[]>('/relationships/thought-of-you', {
        method: 'GET',
        headers: deps.vaultHeaders(),
      })
      .catch(() => []);
    thoughtOfYou.value = Array.isArray(res) ? res : [];
  }

  async function recordContactTouch(personId: string, lastTopic?: string) {
    deps.notice.value = null;
    const updated = await deps.run('Não foi possível registrar o contato.', () =>
      deps.apiRequest<RelationshipPersonItem>(
        `/relationships/people/${encodeURIComponent(personId)}/touch`,
        {
          method: 'POST',
          headers: deps.vaultHeaders(),
          body: lastTopic !== undefined ? { lastTopic } : {},
        },
      ),
    );
    if (updated) {
      deps.people.value = deps.people.value.map((p) => (p.id === updated.id ? updated : p));
      await loadThoughtOfYou();
      deps.notice.value = `Contato com ${updated.displayName} registrado.`;
    }
    return updated;
  }

  async function previewResearch(payload: {
    personId: string;
    kind: ResearchKind;
    queryText?: string;
    linkedNoteId?: string | null;
    maxBudgetBrl?: number | null;
    whenHint?: string;
    cityHint?: string;
  }) {
    deps.notice.value = null;
    researchResult.value = null;
    const res = await deps.run('Não foi possível montar a prévia da pesquisa.', () =>
      deps.apiRequest<ResearchPreviewResult>('/relationships/research/preview', {
        method: 'POST',
        headers: deps.vaultHeaders(),
        body: payload,
      }),
    );
    if (res) researchPreview.value = res;
    return res;
  }

  async function executeResearch(payload: {
    personId: string;
    kind: ResearchKind;
    approvedPreviewText: string;
    previewConfirmed: boolean;
    linkedNoteId?: string | null;
  }) {
    deps.notice.value = null;
    const res = await deps.run('Não foi possível realizar a pesquisa.', () =>
      deps.apiRequest<ResearchExecutionResult>('/relationships/research/execute', {
        method: 'POST',
        headers: deps.vaultHeaders(),
        body: payload,
      }),
    );
    if (res) {
      researchResult.value = res;
      if (!res.blocked) deps.notice.value = res.notice;
    }
    return res;
  }

  return {
    thoughtOfYou,
    researchPreview,
    researchResult,
    clearPeopleAndResearch,
    loadThoughtOfYou,
    recordContactTouch,
    previewResearch,
    executeResearch,
  };
}
