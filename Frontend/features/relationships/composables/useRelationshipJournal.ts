import { ref, type Ref } from 'vue';
import type {
  AgreementReviewOutcome,
  AgreementView,
  MomentView,
  ReflectionView,
} from '../journal.types';
import type { SafetySupportNotice } from '../relationships.types';

interface JournalDeps {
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

export function useRelationshipJournal(deps: JournalDeps) {
  const moments = ref<MomentView[]>([]);
  const reflections = ref<ReflectionView[]>([]);
  const agreements = ref<AgreementView[]>([]);

  function clearJournal() {
    moments.value = [];
    reflections.value = [];
    agreements.value = [];
  }

  async function loadJournal(personId: string) {
    const [mRes, rRes, aRes] = await Promise.all([
      deps.apiRequest<MomentView[]>(`/relationships/moments?personId=${encodeURIComponent(personId)}`, {
        method: 'GET',
        headers: deps.vaultHeaders(),
      }),
      deps.apiRequest<ReflectionView[]>(
        `/relationships/reflections?personId=${encodeURIComponent(personId)}`,
        { method: 'GET', headers: deps.vaultHeaders() },
      ),
      deps.apiRequest<AgreementView[]>(
        `/relationships/agreements?personId=${encodeURIComponent(personId)}`,
        { method: 'GET', headers: deps.vaultHeaders() },
      ),
    ]);
    moments.value = Array.isArray(mRes) ? mRes : [];
    reflections.value = Array.isArray(rRes) ? rRes : [];
    agreements.value = Array.isArray(aRes) ? aRes : [];
  }

  async function createMoment(payload: Record<string, unknown>) {
    deps.notice.value = null;
    const res = await deps.run('Não foi possível guardar o momento.', () =>
      deps.apiRequest<{ moment: MomentView; safetyNotice: SafetySupportNotice }>(
        '/relationships/moments',
        { method: 'POST', headers: deps.vaultHeaders(), body: payload },
      ),
    );
    if (res) {
      moments.value = [res.moment, ...moments.value];
      if (res.safetyNotice.triggered) deps.safetyNotice.value = res.safetyNotice;
      deps.notice.value = 'Momento salvo e cifrado no Diário.';
    }
    return res;
  }

  async function deleteMoment(id: string) {
    const res = await deps.run('Não foi possível remover o momento.', () =>
      deps.apiRequest<{ deleted: true }>(`/relationships/moments/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: deps.vaultHeaders(),
      }),
    );
    if (res) moments.value = moments.value.filter((m) => m.id !== id);
    return res;
  }

  async function exportMomentsAlbum(personId: string) {
    const res = await deps.run('Não foi possível gerar o álbum de momentos.', () =>
      deps.apiRequest<{ fileName: string; html: string; count: number }>(
        `/relationships/moments/album?personId=${encodeURIComponent(personId)}`,
        { method: 'GET', headers: deps.vaultHeaders() },
      ),
    );
    if (res && typeof window !== 'undefined' && typeof URL.createObjectURL === 'function') {
      const blob = new Blob([res.html], { type: 'text/html;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = res.fileName;
      a.click();
      URL.revokeObjectURL(url);
      deps.notice.value = `Álbum com ${res.count} momento(s) baixado em HTML offline.`;
    }
    return res;
  }

  async function createReflection(payload: Record<string, unknown>) {
    deps.notice.value = null;
    const res = await deps.run('Não foi possível salvar a reflexão.', () =>
      deps.apiRequest<{ reflection: ReflectionView; safetyNotice: SafetySupportNotice }>(
        '/relationships/reflections',
        { method: 'POST', headers: deps.vaultHeaders(), body: payload },
      ),
    );
    if (res) {
      reflections.value = [res.reflection, ...reflections.value];
      if (res.safetyNotice.triggered) deps.safetyNotice.value = res.safetyNotice;
      deps.notice.value = 'Reflexão salva e cifrada no Diário.';
    }
    return res;
  }

  async function deleteReflection(id: string) {
    const res = await deps.run('Não foi possível remover a reflexão.', () =>
      deps.apiRequest<{ deleted: true }>(`/relationships/reflections/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: deps.vaultHeaders(),
      }),
    );
    if (res) reflections.value = reflections.value.filter((r) => r.id !== id);
    return res;
  }

  async function createAgreement(payload: Record<string, unknown>) {
    deps.notice.value = null;
    const res = await deps.run('Não foi possível salvar o combinado.', () =>
      deps.apiRequest<{ agreement: AgreementView; safetyNotice: SafetySupportNotice }>(
        '/relationships/agreements',
        { method: 'POST', headers: deps.vaultHeaders(), body: payload },
      ),
    );
    if (res) {
      agreements.value = [res.agreement, ...agreements.value];
      if (res.safetyNotice.triggered) deps.safetyNotice.value = res.safetyNotice;
      deps.notice.value = 'Combinado registrado (sem contador de falhas).';
    }
    return res;
  }

  async function reviewAgreement(
    id: string,
    payload: { outcome: AgreementReviewOutcome; reviewNote?: string; nextReviewDate?: string | null },
  ) {
    const res = await deps.run('Não foi possível registrar a revisão do combinado.', () =>
      deps.apiRequest<{ agreement: AgreementView; safetyNotice: SafetySupportNotice }>(
        `/relationships/agreements/${encodeURIComponent(id)}/review`,
        { method: 'PATCH', headers: deps.vaultHeaders(), body: payload },
      ),
    );
    if (res) {
      agreements.value = agreements.value.map((a) => (a.id === res.agreement.id ? res.agreement : a));
      if (res.safetyNotice.triggered) deps.safetyNotice.value = res.safetyNotice;
    }
    return res;
  }

  async function deleteAgreement(id: string) {
    const res = await deps.run('Não foi possível remover o combinado.', () =>
      deps.apiRequest<{ deleted: true }>(`/relationships/agreements/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: deps.vaultHeaders(),
      }),
    );
    if (res) agreements.value = agreements.value.filter((a) => a.id !== id);
    return res;
  }

  return {
    moments,
    reflections,
    agreements,
    clearJournal,
    loadJournal,
    createMoment,
    deleteMoment,
    exportMomentsAlbum,
    createReflection,
    deleteReflection,
    createAgreement,
    reviewAgreement,
    deleteAgreement,
  };
}
