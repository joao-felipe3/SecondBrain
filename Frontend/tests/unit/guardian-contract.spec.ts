import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '~/composables/api/http';
import { useCharacter } from '~/composables/useCharacter';
import { resetMonitoringState } from '~/composables/useMonitoring';
import type { CharacterSnapshot } from '~/composables/utils/character';
import FocusContractTab from '~/features/monitoring/components/FocusContractTab.vue';
import {
  resetFocusContracts,
  type FocusContractsView,
  type FocusContractView,
} from '~/features/monitoring/composables/useFocusContracts';

const http = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), patch: vi.fn(), remove: vi.fn() }));
vi.mock('~/composables/useApiFetch', () => ({ useApiFetch: () => http }));

const MIN = 60_000;
const NOW = new Date('2026-12-22T14:00:00').getTime();
const at = (minutes: number) => new Date(NOW + minutes * MIN).toISOString();
const contract = (extra: Partial<FocusContractView> = {}): FocusContractView => ({
  id: 'c1',
  state: 'active',
  startsAt: at(-10),
  endsAt: at(80),
  endedAt: null,
  endReason: null,
  categories: ['social', 'games'],
  waitMinutes: 10,
  weeklyExitLimit: 1,
  exit: null,
  breaches: [],
  passes: 0,
  bonusXp: null,
  ...extra,
});
const view = (extra: Partial<FocusContractsView> = {}): FocusContractsView => ({
  open: [],
  recent: [],
  exitsUsed: 0,
  exitPhrase: 'Escolho sair',
  stakes: { bonus: true, exitPenalty: true, penaltyUntil: null },
  fixedAllowlist: [{ label: 'Chamadas', items: [{ matchType: 'app', pattern: 'zoom.exe' }] }],
  ...extra,
});

let current: FocusContractsView;
let wrapper: VueWrapper;

beforeEach(() => {
  vi.useFakeTimers({ now: NOW, toFake: ['Date', 'setInterval', 'clearInterval'] });
  setActivePinia(createPinia());
  resetMonitoringState();
  resetFocusContracts();
  useCharacter().snapshot.value = null;
  current = view();
  for (const mock of Object.values(http)) mock.mockReset();
  http.get.mockImplementation(async () => current);
  http.post.mockImplementation(async () => current);
  http.remove.mockImplementation(async () => current);
});
afterEach(() => {
  wrapper?.unmount();
  vi.useRealTimers();
});

const mountTab = async () => {
  wrapper = mount(FocusContractTab);
  await flushPromises();
  return wrapper;
};
const click = async (text: string) => {
  const button = wrapper.findAll('button').find((b) => b.text().includes(text));
  if (!button) throw new Error(`sem o botão "${text}"`);
  await button.trigger(button.attributes('type') === 'submit' ? 'submit' : 'click');
  await flushPromises();
};

describe('contrato de foco (Fase 13, itens 12, 14, 17 e 18)', () => {
  it('vem desligado, e só envia depois do resumo e da confirmação', async () => {
    const w = await mountTab();
    expect(w.text()).toContain('Está desligado');
    await click('Fazer um contrato');
    await click('Ver o que muda');
    expect(http.post).not.toHaveBeenCalled();
    const text = w.text();
    expect(text).toContain('10 minutos de espera e uma frase digitada, até 1 vez');
    expect(text).toContain('Redes sociais, Vídeo curto, Jogos');
    expect(text).toContain('bloqueio duro');
    expect(text).toContain('Nada é fechado à força');
    expect(text).toContain('até 20 XP');
    expect(text).toContain('15% menos XP por 2 horas');

    current = view({ open: [contract()] });
    await click('Confirmo este contrato');
    expect(http.post.mock.calls[0]).toEqual([
      expect.stringMatching(/\/guardian\/contracts$/),
      {
        startsAt: at(0),
        endsAt: at(50),
        categories: ['social', 'short-video', 'games'],
        appAction: 'minimize',
        waitMinutes: 10,
        weeklyExitLimit: 1,
        confirmed: true,
      },
    ]);
    expect(w.text()).toContain('Faltam 1 h 20 min');
  });

  it('permite escolher pedido normal de fechamento no bloqueio duro (item 13)', async () => {
    const w = await mountTab();
    await click('Fazer um contrato');
    const selects = w.findAll('select');
    await selects[4]!.setValue('close');
    await click('Ver o que muda');
    expect(w.text()).toContain('pedido normal de fechamento');
    expect(w.text()).toContain('Nada é fechado à força');
    current = view({ open: [contract({ appAction: 'close' })] });
    await click('Confirmo este contrato');
    expect(http.post.mock.calls[0]?.[1]).toMatchObject({ appAction: 'close', confirmed: true });
    expect(w.text()).toContain('pedido normal de fechamento');
  });

  it('mostra o XP do contrato cumprido e até quando vale a penalidade da saída', async () => {
    current = view({
      recent: [contract({ state: 'kept', bonusXp: 15 }), contract({ id: 'c2', state: 'left-early' })],
      stakes: { bonus: true, exitPenalty: true, penaltyUntil: at(90) },
    });
    const w = await mountTab();
    expect(w.text()).toContain('Cumprido, +15 XP');
    expect(w.text()).toContain('15% menos XP até');
  });

  it('com as penalidades ou o jogo desligados, não fala do que não acontece', async () => {
    current = view({ stakes: { bonus: false, exitPenalty: false, penaltyUntil: null } });
    const w = await mountTab();
    await click('Fazer um contrato');
    await click('Ver o que muda');
    expect(w.text()).not.toContain('XP');
  });

  it('com Energia ou Sanidade críticas, sugere voltar ao modo Guardião e só encerra no clique', async () => {
    const vitals = (energy: number, sanity: number, hp = 100) => {
      useCharacter().snapshot.value = {
        status: 'active',
        hp,
        maxHp: 100,
        energy,
        sanity,
      } as CharacterSnapshot;
    };
    current = view({ open: [contract()] });
    vitals(60, 80, 5);
    const w = await mountTab();
    expect(w.text()).not.toContain('Voltar ao modo Guardião');

    vitals(10, 80);
    await flushPromises();
    expect(w.text()).toContain('Sua Energia está crítica');
    expect(http.post).not.toHaveBeenCalled();
    current = view();
    await click('Voltar ao modo Guardião');
    expect(http.post.mock.calls).toEqual([
      [expect.stringMatching(/\/contracts\/c1\/emergency$/), { reason: 'Sua Energia está crítica.' }],
    ]);
    // sem contrato, ele só comenta: fazer um continua sendo escolha da pessoa
    expect(w.text()).toContain('o modo Guardião costuma ser');
    expect(w.text()).toContain('Fazer um contrato');
  });

  it('sempre tem fim: até um horário, que pode ser amanhã, ou até a meia-noite', async () => {
    const w = await mountTab();
    await click('Fazer um contrato');
    const selects = () => w.findAll('select');
    await selects()[1]!.setValue('until');
    await click('Ver o que muda');
    expect(w.find('[role="alert"]').text()).toContain('quando acaba');
    await w.find('input[type="time"]').setValue('09:30');
    await click('Ver o que muda');
    expect(w.text()).toMatch(/23\/12,? 09:30/);
    await click('Mudar algo');
    await selects()[1]!.setValue('day');
    await selects()[3]!.setValue(0);
    await click('Ver o que muda');
    expect(w.text()).toMatch(/23\/12,? 00:00/);
    expect(w.text()).toContain('só a emergência encerra');
  });

  it('não segue sem fonte nem com começo no passado', async () => {
    const w = await mountTab();
    await click('Fazer um contrato');
    await w.findAll('select')[0]!.setValue('later');
    await w.find('input[type="datetime-local"]').setValue('2026-12-22T13:00');
    await click('Ver o que muda');
    expect(w.find('[role="alert"]').text()).toContain('já passou');
    await w.findAll('select')[0]!.setValue('now');
    for (const box of w.findAll('input[type="checkbox"]')) await box.setValue(false);
    await click('Ver o que muda');
    expect(w.find('[role="alert"]').text()).toContain('pelo menos uma categoria');
  });

  it('a saída mostra a espera, pede a frase no fim e deixa mudar de ideia', async () => {
    current = view({ open: [contract()] });
    const w = await mountTab();
    current = view({ open: [contract({ exit: { readyAt: at(10), expiresAt: at(40) } })] });
    await click('Quero sair antes do fim');
    expect(http.post.mock.calls[0]?.[0]).toMatch(/\/contracts\/c1\/exit$/);
    expect(w.text()).toContain('Você pode sair em 10:00');
    expect(w.text()).not.toContain('Escolho sair');
    vi.advanceTimersByTime(10 * MIN);
    await flushPromises();
    expect(w.text()).toContain('Escolho sair');
    await w.find('.contract-form input').setValue('escolho sair');
    http.post.mockRejectedValueOnce(new ApiError('400', 400, null, false, 'A frase não confere.'));
    await click('Sair do contrato');
    expect(http.post.mock.calls[1]).toEqual([
      expect.stringMatching(/\/c1\/exit\/confirm$/),
      { phrase: 'escolho sair' },
    ]);
    expect(w.find('[role="alert"]').text()).toBe('A frase não confere.');
    await click('Continuar no contrato');
    expect(http.remove.mock.calls[0]?.[0]).toMatch(/\/c1\/exit$/);
  });

  it('sem saídas na semana, a emergência continua, com ou sem motivo', async () => {
    current = view({ open: [contract()], exitsUsed: 1 });
    const w = await mountTab();
    expect(w.text()).not.toContain('Quero sair antes do fim');
    current = view({ recent: [contract({ state: 'emergency' })], exitsUsed: 1 });
    await click('Emergência: encerrar agora');
    expect(http.post.mock.calls[0]).toEqual([expect.stringMatching(/\/c1\/emergency$/), {}]);
    expect(w.find('[aria-label="Últimos contratos"]').text()).toContain('Emergência');
    expect(w.text()).toContain('Fazer um contrato');
  });

  it('mostra quebras e passagens, e relê quando o contrato acaba', async () => {
    const breach = { kind: 'paused', label: 'O Guardião ficou pausado', at: at(-5) };
    current = view({ open: [contract({ endsAt: at(1), breaches: [breach], passes: 2 })] });
    const w = await mountTab();
    expect(w.text()).toContain('O Guardião ficou pausado');
    expect(w.text()).toContain('deixou passar 2 vezes');
    current = view({ recent: [contract({ state: 'broken', breaches: [breach] })] });
    vi.advanceTimersByTime(MIN + 1000);
    await flushPromises();
    expect(http.get).toHaveBeenCalledTimes(2);
    expect(w.text()).toContain('Até o fim, com 1 quebra');
  });

  it('agendado cancela com um clique, e a lista fixa está à vista', async () => {
    current = view({ open: [contract({ state: 'scheduled', startsAt: at(60), endsAt: at(120) })] });
    const w = await mountTab();
    expect(w.find('details').text()).toContain('zoom.exe');
    current = view();
    await click('Cancelar');
    expect(http.remove.mock.calls[0]?.[0]).toMatch(/\/contracts\/c1$/);
    expect(w.find('[aria-label="Agendados"]').exists()).toBe(false);
  });
});
