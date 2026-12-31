import { computed, ref } from 'vue';
import { assertCanSave, exportErrorMessage, saveFile } from '~/composables/utils/downloadExport';
import { todayKey } from '~/composables/utils/dayKeys';
import type {
  NoteCategory,
  NoteOrigin,
  PartnerEssentials,
  PersonRole,
  RelationshipNoteItem,
  RelationshipPersonItem,
  RelationshipThreadItem,
  SafetySupportNotice,
  ThreadKind,
  ThreadStatus,
} from '../relationships.types';
import { useCareAndGifts } from './useCareAndGifts';
import { useDatesAndTime } from './useDatesAndTime';
import { usePeopleAndResearch } from './usePeopleAndResearch';
import { useRelationshipJournal } from './useRelationshipJournal';
import { useVaultSession } from './useVaultSession';

export function useRelationshipsVault() {
  const people = ref<RelationshipPersonItem[]>([]);
  const activePersonId = ref<string | null>(null);
  const notes = ref<RelationshipNoteItem[]>([]);
  const threads = ref<RelationshipThreadItem[]>([]);
  const safetyNotice = ref<SafetySupportNotice | null>(null);

  const activePerson = computed(
    () => people.value.find((p) => p.id === activePersonId.value) ?? people.value[0] ?? null,
  );

  const session = useVaultSession(
    () => loadUnlockedData(),
    () => {
      people.value = [];
      notes.value = [];
      threads.value = [];
      safetyNotice.value = null;
      careGifts.clearCareAndGifts();
      datesTime.clearDatesAndTime();
      journal.clearJournal();
      peopleResearch.clearPeopleAndResearch();
    },
  );

  const { apiRequest, vaultToken, vaultHeaders, run, notice, error } = session;

  /** Salva no aparelho, inclusive pelo app do celular, e só diz que salvou se salvou. */
  async function saveToDevice(name: string, text: string, type: string, saved: string) {
    try {
      session.expectPicker();
      await saveFile(name, text, type);
      notice.value = saved;
    } catch (cause) {
      error.value = exportErrorMessage(cause, 'Não foi possível salvar o arquivo.');
    }
  }

  const sharedDeps = { apiRequest, vaultHeaders, run, notice, safetyNotice };
  const careGifts = useCareAndGifts(sharedDeps);
  const datesTime = useDatesAndTime(sharedDeps);
  const journal = useRelationshipJournal({ ...sharedDeps, saveToDevice });
  const peopleResearch = usePeopleAndResearch({
    apiRequest,
    vaultHeaders,
    run,
    notice,
    people,
  });

  async function loadUnlockedData(personId?: string) {
    if (!vaultToken.value) return;
    const list = await apiRequest<RelationshipPersonItem[]>('/relationships/people', {
      method: 'GET',
      headers: vaultHeaders(),
    });
    people.value = list;
    const targetId = personId ?? activePersonId.value ?? list[0]?.id ?? null;
    activePersonId.value = targetId;
    if (!targetId) {
      notes.value = [];
      threads.value = [];
      careGifts.clearCareAndGifts();
      datesTime.clearDatesAndTime();
      journal.clearJournal();
      peopleResearch.clearPeopleAndResearch();
      return;
    }
    const [personNotes, personThreads] = await Promise.all([
      apiRequest<RelationshipNoteItem[]>(
        `/relationships/notes?personId=${encodeURIComponent(targetId)}`,
        { method: 'GET', headers: vaultHeaders() },
      ),
      apiRequest<RelationshipThreadItem[]>(
        `/relationships/threads?personId=${encodeURIComponent(targetId)}`,
        { method: 'GET', headers: vaultHeaders() },
      ),
      careGifts.loadCareAndGifts(targetId).catch(() => undefined),
      datesTime.loadDatesAndTime(targetId).catch(() => undefined),
      journal.loadJournal(targetId).catch(() => undefined),
      peopleResearch.loadThoughtOfYou().catch(() => undefined),
    ]);
    notes.value = personNotes;
    threads.value = personThreads;
  }

  async function savePerson(
    payload: {
      displayName: string;
      nickname?: string;
      role?: PersonRole;
      isPrimaryPartner?: boolean;
      essentials?: Partial<PartnerEssentials>;
      notesSummary?: string;
      checkInIntervalDays?: number | null;
      lastTopic?: string;
    },
    existingId?: string,
  ) {
    notice.value = null;
    const saved = await run('Não foi possível salvar os dados.', () =>
      existingId
        ? apiRequest<RelationshipPersonItem>(`/relationships/people/${encodeURIComponent(existingId)}`, {
            method: 'PATCH',
            headers: vaultHeaders(),
            body: payload,
          })
        : apiRequest<RelationshipPersonItem>('/relationships/people', {
            method: 'POST',
            headers: vaultHeaders(),
            body: payload,
          }),
    );
    if (saved) {
      await loadUnlockedData(saved.id);
      notice.value = `Mapa de ${saved.displayName} salvo e cifrado.`;
    }
    return saved;
  }

  async function upsertCircleMember(
    personId: string,
    payload: { id?: string; name: string; relation: string; lastTopic?: string },
  ) {
    const updated = await run('Não foi possível salvar no Quem é quem.', () =>
      apiRequest<RelationshipPersonItem>(
        `/relationships/people/${encodeURIComponent(personId)}/circle`,
        { method: 'POST', headers: vaultHeaders(), body: payload },
      ),
    );
    if (updated) people.value = people.value.map((p) => (p.id === updated.id ? updated : p));
    return updated;
  }

  async function removeCircleMember(personId: string, memberId: string) {
    const updated = await run('Não foi possível remover do Quem é quem.', () =>
      apiRequest<RelationshipPersonItem>(
        `/relationships/people/${encodeURIComponent(personId)}/circle/${encodeURIComponent(memberId)}`,
        { method: 'DELETE', headers: vaultHeaders() },
      ),
    );
    if (updated) people.value = people.value.map((p) => (p.id === updated.id ? updated : p));
    return updated;
  }

  async function upsertGoal(
    personId: string,
    payload: {
      id?: string;
      title: string;
      whyItMatters?: string;
      nextMilestone?: string;
      milestoneDate?: string | null;
      howToSupport?: string;
    },
  ) {
    const res = await run('Não foi possível salvar o objetivo.', () =>
      apiRequest<{ person: RelationshipPersonItem; createdThread: RelationshipThreadItem | null }>(
        `/relationships/people/${encodeURIComponent(personId)}/goals`,
        { method: 'POST', headers: vaultHeaders(), body: payload },
      ),
    );
    if (res) {
      people.value = people.value.map((p) => (p.id === res.person.id ? res.person : p));
      if (res.createdThread) {
        await loadUnlockedData(personId);
        notice.value = 'Objetivo salvo e próximo marco adicionado aos fios abertos.';
      }
    }
    return res;
  }

  async function removeGoal(personId: string, goalId: string) {
    const updated = await run('Não foi possível remover o objetivo.', () =>
      apiRequest<RelationshipPersonItem>(
        `/relationships/people/${encodeURIComponent(personId)}/goals/${encodeURIComponent(goalId)}`,
        { method: 'DELETE', headers: vaultHeaders() },
      ),
    );
    if (updated) {
      people.value = people.value.map((p) => (p.id === updated.id ? updated : p));
      // o lembrete do marco sai junto com o objetivo
      threads.value = await apiRequest<RelationshipThreadItem[]>(
        `/relationships/threads?personId=${encodeURIComponent(personId)}`,
        { method: 'GET', headers: vaultHeaders() },
      ).catch(() => threads.value);
    }
    return updated;
  }

  async function createNote(payload: {
    personId: string;
    text: string;
    category?: NoteCategory;
    origin?: NoteOrigin;
    inInbox?: boolean;
  }) {
    notice.value = null;
    const res = await run('Não foi possível guardar a nota.', () =>
      apiRequest<{ note: RelationshipNoteItem; safetyNotice: SafetySupportNotice }>(
        '/relationships/notes',
        { method: 'POST', headers: vaultHeaders(), body: payload },
      ),
    );
    if (res) {
      notes.value = [res.note, ...notes.value];
      if (res.safetyNotice.triggered) safetyNotice.value = res.safetyNotice;
      notice.value = res.note.inInbox
        ? 'Capturado na caixa a organizar (com sugestão local de categoria).'
        : 'Nota guardada e cifrada.';
    }
    return res;
  }

  async function updateNote(
    noteId: string,
    payload: {
      text?: string;
      category?: NoteCategory;
      origin?: NoteOrigin;
      confirmed?: boolean;
      inInbox?: boolean;
      markReviewed?: boolean;
    },
  ) {
    const res = await run('Não foi possível atualizar a nota.', () =>
      apiRequest<{ note: RelationshipNoteItem; safetyNotice: SafetySupportNotice }>(
        `/relationships/notes/${encodeURIComponent(noteId)}`,
        { method: 'PATCH', headers: vaultHeaders(), body: payload },
      ),
    );
    if (res) {
      notes.value = notes.value.map((n) => (n.id === res.note.id ? res.note : n));
      if (res.safetyNotice.triggered) safetyNotice.value = res.safetyNotice;
    }
    return res;
  }

  async function deleteNote(noteId: string) {
    const res = await run('Não foi possível remover a nota.', () =>
      apiRequest<{ deleted: true }>(`/relationships/notes/${encodeURIComponent(noteId)}`, {
        method: 'DELETE',
        headers: vaultHeaders(),
      }),
    );
    if (res) notes.value = notes.value.filter((n) => n.id !== noteId);
    return res;
  }

  async function createThread(payload: {
    personId: string;
    title: string;
    kind?: ThreadKind;
    targetDate?: string | null;
    followUpDate?: string | null;
    details?: string;
    savedForHardDays?: boolean;
  }) {
    notice.value = null;
    const res = await run('Não foi possível salvar o fio aberto.', () =>
      apiRequest<{ thread: RelationshipThreadItem; safetyNotice: SafetySupportNotice }>(
        '/relationships/threads',
        { method: 'POST', headers: vaultHeaders(), body: payload },
      ),
    );
    if (res) {
      threads.value = [res.thread, ...threads.value];
      if (res.safetyNotice.triggered) safetyNotice.value = res.safetyNotice;
      notice.value =
        res.thread.kind === 'good_news'
          ? 'Boa notícia guardada com lembrete para comemorar dias depois.'
          : 'Adicionado com lembrete discreto.';
    }
    return res;
  }

  async function updateThread(
    threadId: string,
    payload: { status?: ThreadStatus; celebrationNote?: string; savedForHardDays?: boolean },
  ) {
    const res = await run('Não foi possível atualizar o fio aberto.', () =>
      apiRequest<{ thread: RelationshipThreadItem; safetyNotice: SafetySupportNotice }>(
        `/relationships/threads/${encodeURIComponent(threadId)}`,
        { method: 'PATCH', headers: vaultHeaders(), body: payload },
      ),
    );
    if (res) threads.value = threads.value.map((t) => (t.id === res.thread.id ? res.thread : t));
    return res;
  }

  async function deleteThread(threadId: string) {
    const res = await run('Não foi possível remover o fio aberto.', () =>
      apiRequest<{ deleted: true }>(`/relationships/threads/${encodeURIComponent(threadId)}`, {
        method: 'DELETE',
        headers: vaultHeaders(),
      }),
    );
    if (res) threads.value = threads.value.filter((t) => t.id !== threadId);
    return res;
  }

  async function exportPerson(personId: string) {
    const data = await run('Não foi possível exportar os dados.', () =>
      Promise.resolve()
        .then(assertCanSave)
        .then(() =>
          apiRequest<Record<string, unknown>>(
            `/relationships/people/${encodeURIComponent(personId)}/export`,
            { method: 'GET', headers: vaultHeaders() },
          ),
        ),
    );
    if (data) {
      await saveToDevice(
        `quarto-privado-${todayKey()}.json`,
        JSON.stringify(data, null, 2),
        'application/json',
        'Exportação completa desta pessoa salva em JSON.',
      );
    }
    return data;
  }

  async function deletePerson(personId: string) {
    const res = await run('Não foi possível apagar os dados desta pessoa.', () =>
      apiRequest<{ deleted: true }>(`/relationships/people/${encodeURIComponent(personId)}`, {
        method: 'DELETE',
        headers: vaultHeaders(),
      }),
    );
    if (res) {
      await loadUnlockedData();
      notice.value = 'Todos os dados, notas e fios desta pessoa foram apagados.';
    }
    return res;
  }

  return {
    ...session,
    ...careGifts,
    ...datesTime,
    ...journal,
    ...peopleResearch,
    people,
    activePerson,
    activePersonId,
    notes,
    threads,
    safetyNotice,
    loadUnlockedData,
    savePerson,
    upsertCircleMember,
    removeCircleMember,
    upsertGoal,
    removeGoal,
    createNote,
    updateNote,
    deleteNote,
    createThread,
    updateThread,
    deleteThread,
    exportPerson,
    deletePerson,
  };
}
