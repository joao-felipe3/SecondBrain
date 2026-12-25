// Vencimentos (Fase 17B, item 9): as regras, a janela, o calendário e o aviso com o app aberto.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';

const request = vi.hoisted(() => vi.fn());
vi.mock('~/composables/api/http', async (original) => ({
  ...(await original<typeof import('~/composables/api/http')>()),
  apiRequest: request,
}));

import { clearNotices, useNotices } from '~/composables/ui/useNotice';
import { DUE_LOG_KEY, resetRemindersState, useReminders } from '~/composables/useReminders';
import { resetSettingsState, useSettings } from '~/composables/useSettings';
import { resetDueItems, openDueItems, useDueItems } from '~/composables/useDueItems';
import { addDays, todayKey } from '~/composables/utils/dayKeys';
import {
  dueNoticeKey,
  dueText,
  dueUntil,
  groupDue,
  noticeOptions,
  repeatOptions,
  repeatText,
  type DueItem,
} from '~/composables/utils/dueItems';
import { dueCalendarItems, groupByDay } from '~/features/calendar/composables/calendarDays';
import DueItemForm from '~/features/due-items/components/DueItemForm.vue';
import DueItemsDialog from '~/features/due-items/components/DueItemsDialog.vue';

const { notices } = useNotices();
const today = todayKey();
const due = (id: string, extra: Partial<DueItem> = {}): DueItem => ({
  id,
  name: `Item ${id}`,
  kind: 'bill',
  dueOn: today,
  everyMonths: 1,
  noticeDays: 3,
  note: null,
  doneOn: null,
  closed: false,
  ...extra,
});

beforeEach(() => {
  setActivePinia(createPinia());
  resetDueItems();
  clearNotices();
  request.mockReset();
});

describe('regras', () => {
  it('textos de repetição e de quando vence', () => {
    expect([null, 1, 3, 12, 60].map(repeatText)).toEqual([
      'Não repete',
      'Todo mês',
      'A cada 3 meses',
      'Todo ano',
      'A cada 5 anos',
    ]);
    const text = (days: number) => dueText(addDays('2027-01-10', days), '2027-01-10');
    expect([0, 1, 5, -1, -3].map(text)).toEqual([
      'vence hoje',
      'vence amanhã',
      'vence em 5 dias',
      'venceu ontem',
      'venceu há 3 dias',
    ]);
  });

  it('uma repetição ou antecedência fora da lista continua escolhível', () => {
    expect(repeatOptions(4).map(({ title }) => title)).toContain('A cada 4 meses');
    expect(noticeOptions(10).map(({ value }) => value)).toEqual([0, 1, 3, 7, 10, 15, 30, 60, 90]);
  });

  it('separa vencidos, próximos, distantes e resolvidos', () => {
    const items = [
      due('a', { dueOn: addDays(today, -2) }),
      due('b', { dueOn: addDays(today, 30) }),
      due('c', { dueOn: addDays(today, 31) }),
      due('d', { closed: true, dueOn: addDays(today, -9) }),
    ];
    expect(groupDue(items, today).map(({ id, items: [first] }) => [id, first!.id])).toEqual([
      ['late', 'a'],
      ['soon', 'b'],
      ['later', 'c'],
      ['closed', 'd'],
    ]);
    expect(dueUntil(items, addDays(today, 8)).map(({ id }) => id)).toEqual(['a']);
  });

  it('avisa com a antecedência e no dia, com chaves diferentes', () => {
    const item = due('a', { dueOn: '2027-01-10', noticeDays: 7 });
    expect(dueNoticeKey(item, '2027-01-02')).toBeNull();
    expect(dueNoticeKey(item, '2027-01-03')).toBe('a:2027-01-10:ahead');
    expect(dueNoticeKey(item, '2027-01-10')).toBe('a:2027-01-10:day');
    expect(dueNoticeKey({ ...item, closed: true }, '2027-01-10')).toBeNull();
  });

  it('no calendário, só os que estão em aberto', () => {
    const items = dueCalendarItems([due('a'), due('b', { closed: true })]);
    expect(
      groupByDay(items)
        .get(today)!
        .map(({ title }) => title),
    ).toEqual(['Vence: Item a']);
  });
});

describe('DueItemForm', () => {
  const mountForm = (item: DueItem | null = null, save = vi.fn(async () => null as string | null)) => ({
    save,
    w: mount(DueItemForm, { props: { item, save } }),
  });
  const kind = (w: ReturnType<typeof mountForm>['w'], text: string) =>
    w.findAll('.kind').find((b) => b.text().includes(text))!;

  it('o tipo sugere a repetição e o aviso, até a pessoa escolher os dela', async () => {
    const { w, save } = mountForm();
    await kind(w, 'Documento').trigger('click');
    await w.get('input[type="text"]').setValue(' Passaporte ');
    await w.get('input[type="date"]').setValue('2027-03-10');
    const [, notice] = w.findAll('select');
    await notice!.setValue(60);
    await kind(w, 'Carro').trigger('click');
    await w.get('form').trigger('submit');
    await flushPromises();
    expect(save).toHaveBeenCalledWith({
      id: undefined,
      name: 'Passaporte',
      kind: 'car',
      dueOn: '2027-03-10',
      everyMonths: null,
      noticeDays: 60,
      note: null,
    });
    expect(w.emitted('close')).toHaveLength(1);
  });

  it('sem nome ou sem dia, diz o que falta; o erro do servidor mantém o formulário', async () => {
    const { w, save } = mountForm(
      null,
      vi.fn(async () => 'Sem conexão.'),
    );
    await w.get('form').trigger('submit');
    expect(w.get('[role="alert"]').text()).toBe('Dê um nome ao registro.');
    await w.get('input[type="text"]').setValue('Luz');
    await w.get('form').trigger('submit');
    expect(w.get('[role="alert"]').text()).toBe('Escolha o dia em que vence.');
    await w.get('input[type="date"]').setValue('2027-03-10');
    await w.get('form').trigger('submit');
    await flushPromises();
    expect(save).toHaveBeenCalledTimes(1);
    expect(w.get('[role="alert"]').text()).toBe('Sem conexão.');
    expect(w.emitted('close')).toBeUndefined();
  });

  it('um resolvido volta pedindo a data nova', () => {
    const { w } = mountForm(due('a', { closed: true, dueOn: '2027-01-01' }));
    expect((w.get('input[type="date"]').element as HTMLInputElement).value).toBe('');
  });
});

describe('DueItemsDialog', () => {
  const open = async (items: DueItem[], id?: string) => {
    request.mockResolvedValue(items);
    openDueItems(id);
    const w = mount(DueItemsDialog, {
      global: { stubs: { VDialog: { template: '<div><slot /></div>' } } },
    });
    await flushPromises();
    return w;
  };

  it('resolver diz o próximo vencimento e dá para desfazer', async () => {
    const w = await open([due('a')], 'a');
    expect(w.get('.is-focus').text()).toContain('vence hoje');
    request.mockResolvedValueOnce(due('a', { dueOn: '2030-01-31' }));
    await w.get('.due-btn').trigger('click');
    await flushPromises();
    expect(request).toHaveBeenCalledWith('/due-items/a/done', {
      method: 'POST',
      body: { today },
    });
    const notice = notices.value.at(-1)!;
    expect(notice.text).toBe('“Item a” resolvido. Próximo: 31/01/2030.');
    notice.action!.run();
    await flushPromises();
    expect(request).toHaveBeenCalledWith('/due-items/a/undo-done', { method: 'POST', body: undefined });
  });

  it('sem nada, explica para que serve; sem resposta, deixa tentar de novo', async () => {
    expect((await open([])).text()).toContain('Nada cadastrado');
    resetDueItems();
    request.mockRejectedValue(new Error('sem rede'));
    openDueItems();
    const w = mount(DueItemsDialog, {
      global: { stubs: { VDialog: { template: '<div><slot /></div>' } } },
    });
    await flushPromises();
    expect(w.get('[role="alert"]').text()).toContain('Não foi possível abrir');
    request.mockResolvedValue([due('a')]);
    await w.get('[role="alert"] button').trigger('click');
    await flushPromises();
    expect(w.findAll('.due-item')).toHaveLength(1);
  });

  it('apagar some na hora, e desfazer traz de volta sem falar com o servidor', async () => {
    const w = await open([due('a')]);
    await w
      .findAll('.due-link')
      .find((b) => b.text() === 'Apagar')!
      .trigger('click');
    expect(w.findAll('.due-item')).toHaveLength(0);
    notices.value.at(-1)!.action!.run();
    await flushPromises();
    expect(w.findAll('.due-item')).toHaveLength(1);
    expect(request).toHaveBeenCalledTimes(1);
    expect(useDueItems().items.value).toHaveLength(1);
  });
});

describe('aviso com o app aberto', () => {
  const at = (hour: number) => {
    const now = new Date();
    now.setHours(hour, 0, 0, 0);
    return now;
  };
  const setup = async (items: DueItem[], settings: object = { privateMode: false }) => {
    window.localStorage.removeItem(DUE_LOG_KEY);
    resetSettingsState();
    resetRemindersState();
    request.mockImplementation(async (path: string) =>
      path === '/due-items' ? items : { userId: 'u', ...settings },
    );
    await useSettings().ensureSettings();
    await useDueItems().ensure();
    return useReminders();
  };

  it('avisa uma vez, a partir das 9h, e abre o registro', async () => {
    const reminders = await setup([due('a'), due('b', { dueOn: addDays(today, 9) })]);
    expect(reminders.checkDueItems(at(8))).toBe(0);
    expect(reminders.checkDueItems(at(10))).toBe(1);
    expect(reminders.checkDueItems(at(11))).toBe(0);
    const notice = notices.value.at(-1)!;
    expect(notice.text).toBe('Vencimento\nItem a vence hoje.');
    notice.action!.run();
    expect(useDueItems().isOpen.value).toBe(true);
    expect(useDueItems().focusId.value).toBe('a');
  });

  it('no modo privado não diz nomes, e com os avisos silenciados não toca', async () => {
    const discreet = await setup([due('a')], { privateMode: true });
    discreet.checkDueItems(at(10));
    expect(notices.value.at(-1)!.text).not.toContain('Item a');
    const silent = await setup([due('a')], { privateMode: false, silenceNotifications: true });
    expect(silent.checkDueItems(at(10))).toBe(0);
  });
});
