import { beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { ApiError } from '~/composables/api/http';
import MentorSheet from '~/features/chronicles/components/MentorSheet.vue';
import { formatFocus, ledgerLines, nextTalk, type MentorWeek } from '~/features/chronicles/mentor';

const http = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
vi.mock('~/composables/useApiFetch', () => ({ useApiFetch: () => http }));
vi.mock('~/composables/utils/userId', () => ({ getUserId: () => 'u1' }));

const stats = {
  focusMinutes: 200,
  focusSessions: 8,
  interrupted: 2,
  tasksDone: 12,
  overdue: 4,
  streakDays: 1,
  victories: 2,
};
const weekBefore = (): MentorWeek => ({
  stats,
  answers: {
    learned: [
      'Prometi mais do que cabia',
      'Tarefas pequenas andam rápido',
      'Começar pelo difícil ajuda',
    ],
    adjustment: [
      'Fechar os prazos atrasados',
      'Planejar a semana no domingo',
      'Revisar o plano na quarta',
    ],
  },
  previous: { entryId: 'm0', adjustment: 'Menos reuniões', createdAt: null },
  current: null,
  nextInDays: null,
});
const weekAfter = (accepted = false): MentorWeek => ({
  stats,
  previous: null,
  current: {
    entryId: 'm1',
    createdAt: null,
    counsel: {
      text: 'Você falou em reuniões e 4 tarefas venceram: feche os prazos.',
      suggestion: 'deadline',
      reason: '4 tarefas passaram do prazo',
      source: 'ai',
      accepted,
    },
    suggestion: {
      kind: 'deadline',
      label: 'Priorizar prazos',
      effect: 'os prazos pesam mais no Plano do Dia',
      reason: '4 tarefas passaram do prazo',
    },
  },
  nextInDays: 6,
});

const mountSheet = async () => {
  const w = mount(MentorSheet);
  await flushPromises();
  return w;
};
const seal = (w: Awaited<ReturnType<typeof mountSheet>>) => w.find('.wax-seal');
const noteText = (w: Awaited<ReturnType<typeof mountSheet>>) => w.find('.sheet-note').text();

describe('folha do Mestre: contas', () => {
  it('escreve o foco, as linhas do relatório e quando é a próxima conversa', () => {
    expect(formatFocus(200)).toBe('3h20');
    expect(ledgerLines(stats)).toEqual([
      { label: 'Foco', value: '3h20 · 8 sessões' },
      { label: 'Concluídas', value: '12 tarefas' },
      { label: 'Prazo vencido', value: '4 tarefas', warn: true },
      { label: 'Chama', value: '1 dia' },
    ]);
    expect(ledgerLines({ ...stats, focusSessions: 0, focusMinutes: 0 })[0]!.value).toBe('nenhum');
    expect(nextTalk(1)).toBe('próxima conversa amanhã');
    expect(nextTalk(6)).toBe('próxima conversa em 6 dias');
  });
});

describe('folha do Mestre: a conversa', () => {
  beforeEach(() => {
    http.get.mockReset();
    http.post.mockReset();
  });

  it('mostra o relatório e pergunta se cumpriu o ajuste anterior; a resposta vai junto', async () => {
    http.get.mockResolvedValueOnce(weekBefore());
    const w = await mountSheet();
    expect(w.findAll('.mentor-ledger dd').map((d) => d.text())).toEqual([
      '3h20 · 8 sessões',
      '12 tarefas',
      '4 tarefas',
      '1 dia',
    ]);
    expect(w.find('.mentor-promise p').text()).toBe('Você prometeu: Menos reuniões Cumpriu?');
    await w.find('input[value="partial"]').setValue(true);
    await seal(w).trigger('click'); // Conversar

    // respostas prontas: sem campo de escrever; cumprido em parte, a primeira opção de ajuste é tentar de novo
    expect(w.findAll('textarea')).toHaveLength(0);
    const [learnedOpts, adjustOpts] = w.findAll('.ink-options').map((ul) => ul.findAll('.ink-option'));
    expect(learnedOpts!.map((b) => b.text())).toEqual(weekBefore().answers!.learned);
    expect(adjustOpts!.map((b) => b.text())).toEqual([
      'Tentar de novo: Menos reuniões',
      'Fechar os prazos atrasados',
      'Planejar a semana no domingo',
    ]);
    await learnedOpts![1]!.trigger('click');
    expect(learnedOpts![1]!.attributes('aria-pressed')).toBe('true');
    await adjustOpts![0]!.trigger('click');

    // "escrever" abre o campo com a escolha, para mudar à vontade
    await w.findAll('.mentor-question__head .ink-link')[0]!.trigger('click');
    const learnedField = w.find('textarea');
    expect((learnedField.element as HTMLTextAreaElement).value).toBe('Tarefas pequenas andam rápido');
    await learnedField.setValue('Tarefas pequenas andam rápido de manhã');

    http.post.mockResolvedValueOnce({ entry: {}, updatedSettings: {} });
    http.get.mockResolvedValueOnce(weekAfter());
    await seal(w).trigger('click'); // Pedir conselho
    await flushPromises();
    expect(http.post).toHaveBeenCalledWith('/chronicles/u1/mentor-scene', {
      learned: 'Tarefas pequenas andam rápido de manhã',
      adjustment: 'Tentar de novo: Menos reuniões',
      previousOutcome: 'partial',
    });
    expect(w.emitted('recorded')).toHaveLength(1);
    expect(w.find('.mentor-counsel').text()).toMatch(/^Você falou em reuniões/);
    expect(w.find('.mentor-suggestion').text()).toBe(
      'Priorizar prazos: os prazos pesam mais no Plano do Dia.',
    );
    expect(noteText(w)).toBe('próxima conversa em 6 dias');
  });

  it('não pede conselho sem as duas respostas e diz o que falta', async () => {
    http.get.mockResolvedValueOnce(weekBefore());
    const w = await mountSheet();
    await seal(w).trigger('click');
    await seal(w).trigger('click');
    expect(http.post).not.toHaveBeenCalled();
    expect(noteText(w)).toBe('Escolha ou escreva o que aprendeu e o que ajustar.');
    expect(w.findAll('.mentor-question__head .is-warning')).toHaveLength(2);
    await w.findAll('.ink-option')[0]!.trigger('click');
    await seal(w).trigger('click');
    expect(noteText(w)).toBe('Falta dizer o que ajustar.');
    await w.findAll('.ink-option')[3]!.trigger('click');
    expect(noteText(w)).toBe('escolha ou escreva');
  });

  it('a recusa do Backend aparece como ele escreveu; servidor fora vira o texto da folha', async () => {
    http.get.mockRejectedValueOnce(new ApiError('fetch failed', 0)); // sem relatório: vai direto às perguntas
    const w = await mountSheet();
    expect(w.find('.mentor-ledger').exists()).toBe(false);
    await w.findAll('textarea')[0]!.setValue('a');
    await w.findAll('textarea')[1]!.setValue('b');
    const msg = 'A Cena com o Mestre já foi realizada nesta semana.';
    http.post.mockRejectedValueOnce(new ApiError(msg, 400, null, false, msg));
    await seal(w).trigger('click');
    await flushPromises();
    expect(noteText(w)).toBe(msg);
    http.post.mockRejectedValueOnce(new ApiError('Internal server error', 500, null, false, 'x'));
    await seal(w).trigger('click');
    await flushPromises();
    expect(noteText(w)).toBe('O Mestre não pôde ouvir agora. Tente de novo mais tarde.');
    expect(w.find('.sheet-note').classes()).toContain('is-warning');
  });

  it('com a conversa da semana feita, mostra o conselho e o lacre de segui-lo', async () => {
    http.get.mockResolvedValueOnce(weekAfter());
    const w = await mountSheet();
    expect(seal(w).text()).toBe('Seguir o conselho');
    http.post.mockResolvedValueOnce({ entry: {}, updatedSettings: { planWeightDeadline: 140 } });
    await seal(w).trigger('click');
    await flushPromises();
    expect(http.post).toHaveBeenCalledWith('/chronicles/u1/mentor-scene/m1/accept');
    expect(w.find('.wax-seal').exists()).toBe(false);
    expect(w.find('.mentor-done').text()).toBe('Conselho seguido.');

    http.get.mockResolvedValueOnce(weekAfter(true));
    const seguido = await mountSheet();
    expect(seguido.find('.wax-seal').exists()).toBe(false);
    expect(seguido.find('.mentor-done').exists()).toBe(true);
  });
});
