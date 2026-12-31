import { ref, type Ref } from 'vue';
import type {
  CareItemView,
  GiftView,
  ImportantDateView,
  OffDateTreatSuggestion,
} from '../care-gifts.types';
import type { SafetySupportNotice } from '../relationships.types';

interface CareGiftsDeps {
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

export function useCareAndGifts(deps: CareGiftsDeps) {
  const careItems = ref<CareItemView[]>([]);
  const pastHelpfulIdeas = ref<string[]>([]);
  const importantDates = ref<ImportantDateView[]>([]);
  const giftIdeas = ref<GiftView[]>([]);
  const giftHistory = ref<GiftView[]>([]);
  const offDateTreat = ref<OffDateTreatSuggestion | null>(null);

  function clearCareAndGifts() {
    careItems.value = [];
    pastHelpfulIdeas.value = [];
    importantDates.value = [];
    giftIdeas.value = [];
    giftHistory.value = [];
    offDateTreat.value = null;
  }

  async function loadCareAndGifts(personId: string) {
    const [careRes, datesRes, giftsRes, treatRes] = await Promise.all([
      deps.apiRequest<{ items: CareItemView[]; pastHelpfulIdeas: string[] }>(
        `/relationships/care?personId=${encodeURIComponent(personId)}`,
        { method: 'GET', headers: deps.vaultHeaders() },
      ),
      deps.apiRequest<ImportantDateView[]>(
        `/relationships/dates?personId=${encodeURIComponent(personId)}`,
        { method: 'GET', headers: deps.vaultHeaders() },
      ),
      deps.apiRequest<{ ideas: GiftView[]; history: GiftView[] }>(
        `/relationships/gifts?personId=${encodeURIComponent(personId)}`,
        { method: 'GET', headers: deps.vaultHeaders() },
      ),
      deps.apiRequest<OffDateTreatSuggestion>(
        `/relationships/off-date-treat?personId=${encodeURIComponent(personId)}`,
        { method: 'GET', headers: deps.vaultHeaders() },
      ),
    ]);
    careItems.value = Array.isArray(careRes?.items) ? careRes.items : [];
    pastHelpfulIdeas.value = Array.isArray(careRes?.pastHelpfulIdeas) ? careRes.pastHelpfulIdeas : [];
    importantDates.value = Array.isArray(datesRes) ? datesRes : [];
    giftIdeas.value = Array.isArray(giftsRes?.ideas) ? giftsRes.ideas : [];
    giftHistory.value = Array.isArray(giftsRes?.history) ? giftsRes.history : [];
    offDateTreat.value = treatRes && typeof treatRes.enabled === 'boolean' ? treatRes : null;
  }

  async function createCareItem(payload: Record<string, unknown>) {
    deps.notice.value = null;
    const res = await deps.run('Não foi possível salvar o cuidado.', () =>
      deps.apiRequest<{ item: CareItemView; safetyNotice: SafetySupportNotice }>('/relationships/care', {
        method: 'POST',
        headers: deps.vaultHeaders(),
        body: payload,
      }),
    );
    if (res) {
      careItems.value = [res.item, ...careItems.value];
      if (res.safetyNotice.triggered) deps.safetyNotice.value = res.safetyNotice;
      deps.notice.value = res.item.routineCommitmentId
        ? 'Salvo e reservado na rotina apenas como "Reservado".'
        : 'Registro de cuidado salvo e cifrado.';
    }
    return res;
  }

  async function updateCareItem(id: string, payload: Record<string, unknown>) {
    const updated = await deps.run('Não foi possível atualizar o registro.', () =>
      deps.apiRequest<CareItemView>(`/relationships/care/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: deps.vaultHeaders(),
        body: payload,
      }),
    );
    if (updated) {
      careItems.value = careItems.value.map((c) => (c.id === updated.id ? updated : c));
      if (updated.kind === 'discreet_help' && updated.helped) {
        const others = pastHelpfulIdeas.value.filter((idea) => idea !== updated.title);
        pastHelpfulIdeas.value = updated.helped === 'no' ? others : [updated.title, ...others];
      }
    }
    return updated;
  }

  async function deleteCareItem(id: string) {
    const res = await deps.run('Não foi possível remover o registro.', () =>
      deps.apiRequest<{ deleted: true }>(`/relationships/care/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: deps.vaultHeaders(),
      }),
    );
    if (res) careItems.value = careItems.value.filter((c) => c.id !== id);
    return res;
  }

  async function createImportantDate(payload: Record<string, unknown>) {
    deps.notice.value = null;
    const created = await deps.run('Não foi possível salvar a data importante.', () =>
      deps.apiRequest<ImportantDateView>('/relationships/dates', {
        method: 'POST',
        headers: deps.vaultHeaders(),
        body: payload,
      }),
    );
    if (created) {
      importantDates.value = [...importantDates.value, created].sort(
        (a, b) => a.schedule.daysUntil - b.schedule.daysUntil,
      );
      deps.notice.value = 'Data cadastrada com avisos escalonados discretos.';
    }
    return created;
  }

  async function updateImportantDate(id: string, payload: Record<string, unknown>) {
    deps.notice.value = null;
    const updated = await deps.run('Não foi possível atualizar a data importante.', () =>
      deps.apiRequest<ImportantDateView>(`/relationships/dates/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: deps.vaultHeaders(),
        body: payload,
      }),
    );
    if (updated) {
      importantDates.value = importantDates.value
        .map((d) => (d.id === updated.id ? updated : d))
        .sort((a, b) => a.schedule.daysUntil - b.schedule.daysUntil);
      deps.notice.value = 'Data importante atualizada.';
    }
    return updated;
  }

  async function deleteImportantDate(id: string) {
    const res = await deps.run('Não foi possível remover a data.', () =>
      deps.apiRequest<{ deleted: true }>(`/relationships/dates/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: deps.vaultHeaders(),
      }),
    );
    if (res) importantDates.value = importantDates.value.filter((d) => d.id !== id);
    return res;
  }

  async function createGift(payload: Record<string, unknown>, personId: string) {
    deps.notice.value = null;
    const created = await deps.run('Não foi possível adicionar o presente.', () =>
      deps.apiRequest<GiftView>('/relationships/gifts', {
        method: 'POST',
        headers: deps.vaultHeaders(),
        body: payload,
      }),
    );
    if (created) {
      await refreshGifts(personId);
      deps.notice.value =
        created.origin === 'she_asked'
          ? 'Pedido dela salvo no topo do banco de presentes.'
          : 'Presente adicionado ao banco.';
    }
    return created;
  }

  async function updateGift(id: string, payload: Record<string, unknown>, personId: string) {
    const updated = await deps.run('Não foi possível atualizar o presente.', () =>
      deps.apiRequest<GiftView>(`/relationships/gifts/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: deps.vaultHeaders(),
        body: payload,
      }),
    );
    if (updated) await refreshGifts(personId);
    return updated;
  }

  async function deleteGift(id: string, personId: string) {
    const res = await deps.run('Não foi possível remover o presente.', () =>
      deps.apiRequest<{ deleted: true }>(`/relationships/gifts/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: deps.vaultHeaders(),
      }),
    );
    if (res) await refreshGifts(personId);
    return res;
  }

  async function refreshGifts(personId: string) {
    const giftsRes = await deps.apiRequest<{ ideas: GiftView[]; history: GiftView[] }>(
      `/relationships/gifts?personId=${encodeURIComponent(personId)}`,
      { method: 'GET', headers: deps.vaultHeaders() },
    );
    giftIdeas.value = giftsRes.ideas;
    giftHistory.value = giftsRes.history;
  }

  async function previewOffDateTreat(personId: string) {
    const res = await deps.run('Não foi possível buscar sugestão de mimo.', () =>
      deps.apiRequest<OffDateTreatSuggestion>(
        `/relationships/off-date-treat?personId=${encodeURIComponent(personId)}&preview=true`,
        { method: 'GET', headers: deps.vaultHeaders() },
      ),
    );
    if (res) offDateTreat.value = res;
    return res;
  }

  return {
    careItems,
    pastHelpfulIdeas,
    importantDates,
    giftIdeas,
    giftHistory,
    offDateTreat,
    clearCareAndGifts,
    loadCareAndGifts,
    createCareItem,
    updateCareItem,
    deleteCareItem,
    createImportantDate,
    updateImportantDate,
    deleteImportantDate,
    createGift,
    updateGift,
    deleteGift,
    previewOffDateTreat,
  };
}
