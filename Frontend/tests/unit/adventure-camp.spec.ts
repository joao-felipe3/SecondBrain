import { beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import AdventureCamp from '~/features/adventure/components/AdventureCamp.vue';
import QuestPicker from '~/features/adventure/components/QuestPicker.vue';
import {
  resetAdventureState,
  useAdventure,
  type AdventureView,
} from '~/features/adventure/composables/useAdventure';
import { resetCharacterState, useCharacter } from '~/composables/useCharacter';

const http = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
vi.mock('~/composables/useApiFetch', () => ({ useApiFetch: () => http }));

const option = (id: string, label: string, extra = {}) => ({
  id,
  label,
  herbs: 0,
  risky: null,
  target: null,
  available: true,
  ...extra,
});

const camp = (extra: Partial<AdventureView> = {}): AdventureView => ({
  focusDone: 2,
  length: 8,
  herbs: 4,
  potions: 0,
  lampLit: false,
  stops: [
    { focus: 1, title: 'A porta do Saguão' },
    { focus: 2, title: 'O batedor ferido' },
    { focus: 3, title: null },
  ],
  quest: { kind: 'gather', taskId: 't1' },
  camp: {
    focus: 2,
    herbsGained: 2,
    scene: {
      title: 'O batedor ferido',
      lines: [
        { who: 'narrador', text: 'Um rapaz está caído.' },
        { who: 'agda', text: 'Cuide dele.' },
      ],
      boss: false,
    },
    outcome: null,
  },
  decision: {
    id: 'scout',
    options: [option('help', 'Ajudar', { herbs: -2 }), option('keep', 'Guardar')],
  },
  ending: null,
  ...extra,
});

async function open(view: AdventureView) {
  http.get.mockResolvedValue(view);
  const wrapper = mount(AdventureCamp);
  await flushPromises();
  return wrapper;
}
const button = (wrapper: Awaited<ReturnType<typeof open>>, text: string) =>
  wrapper.findAll('button').find((b) => b.text().startsWith(text))!;

beforeEach(() => {
  resetAdventureState();
  resetCharacterState();
  http.get.mockReset();
  http.post.mockReset();
});

describe('Acampamento da aventura', () => {
  it('sem quest na tarefa, não mostra nada', async () => {
    const wrapper = await open(camp({ quest: null }));
    expect(wrapper.find('.camp').exists()).toBe(false);
  });

  it('conta a cena uma fala por vez, com o retrato de quem fala, antes das escolhas', async () => {
    const wrapper = await open(camp());
    expect(wrapper.text()).toContain('Um rapaz está caído.');
    expect(wrapper.find('.camp-talk img').exists()).toBe(false);
    expect(button(wrapper, 'Ajudar')).toBeUndefined();

    await button(wrapper, 'Continuar').trigger('click');

    expect(wrapper.text()).toContain('Mestra Agda');
    expect(wrapper.find('.camp-talk img').attributes('src')).toContain('portraits/agda.webp');
    expect(button(wrapper, 'Ajudar')).toBeDefined();
  });

  it('mostra a cena, o saque e as escolhas, e manda a resposta', async () => {
    const wrapper = await open(camp());
    expect(wrapper.text()).toContain('O batedor ferido');
    await button(wrapper, 'Pular conversa').trigger('click');
    expect(wrapper.text()).toContain('+2 ervas de mana');
    expect(wrapper.text()).toContain('Floresta 2/8');

    http.post.mockResolvedValue(
      camp({
        decision: null,
        camp: { ...camp().camp!, outcome: { text: 'Ele anda.', roll: null, success: true } },
      }),
    );
    await button(wrapper, 'Ajudar').trigger('click');
    await flushPromises();

    expect(http.post).toHaveBeenCalledWith('/adventure/decision/default-user', { optionId: 'help' });
    expect(wrapper.text()).toContain('Ele anda.');
  });

  it('o mapa mostra onde você está, e só a lamparina revela o risco dos caminhos', async () => {
    const wrapper = await open(camp());
    await button(wrapper, 'Mapa').trigger('click');

    expect(wrapper.text()).toContain('Você está em: O batedor ferido. 2 de 8 trechos revelados.');
    expect(wrapper.text()).toContain('Ajudar: no escuro');
    expect(wrapper.findAll('.map-stop.is-known')).toHaveLength(2);

    await button(wrapper, 'Pular conversa').trigger('click');
    http.post.mockResolvedValue(
      camp({
        lampLit: true,
        decision: {
          id: 'scout',
          options: [
            option('help', 'Ajudar', { risky: false }),
            option('keep', 'Guardar', { risky: true, target: 8 }),
          ],
        },
      }),
    );
    await button(wrapper, 'Acender a lamparina').trigger('click');
    await flushPromises();

    expect(wrapper.text()).toContain('Ajudar: sem risco');
    expect(wrapper.text()).toContain('Guardar: dado 8+');
  });

  it('com 12 focos, o mapa vai até o fim, e os personagens novos falam', async () => {
    const stops = Array.from({ length: 12 }, (_, i) => ({ focus: i + 1, title: `Lugar ${i + 1}` }));
    const scene = {
      title: 'O sino',
      boss: false,
      lines: [
        { who: 'tome' as const, text: 'Por ali ninguém vigia.' },
        { who: 'irma' as const, text: 'O sino voltou.' },
      ],
    };
    const wrapper = await open(
      camp({
        focusDone: 12,
        length: 12,
        stops,
        decision: null,
        camp: { ...camp().camp!, focus: 12, scene },
      }),
    );
    expect(wrapper.text()).toContain('Tomé');
    expect(wrapper.find('.camp-talk img').attributes('src')).toContain('portraits/rapaz.webp');
    await button(wrapper, 'Continuar').trigger('click');
    expect(wrapper.text()).toContain('A irmã de Tomé');
    expect(wrapper.find('.camp-talk img').exists()).toBe(false);

    await button(wrapper, 'Mapa').trigger('click');
    expect(wrapper.findAll('.map-stop.is-known')).toHaveLength(12);
    expect(wrapper.text()).toContain('12 de 12 trechos revelados.');
  });

  it('Nara é uma silhueta só enquanto é uma voz na névoa', async () => {
    const speaking = (decision: string | null) =>
      open(
        camp({
          camp: {
            ...camp().camp!,
            decision,
            scene: { title: 'Nara', boss: false, lines: [{ who: 'nara', text: 'Bram...?' }] },
          },
        }),
      );
    expect((await speaking('voice')).find('.camp-face').classes()).toContain('is-unseen');
    resetAdventureState();
    expect((await speaking(null)).find('.camp-face').classes()).not.toContain('is-unseen');
  });

  it('deixar passar manda a decisão vazia', async () => {
    const wrapper = await open(camp());
    await button(wrapper, 'Pular conversa').trigger('click');
    await button(wrapper, 'Deixar passar').trigger('click');
    expect(http.post).toHaveBeenCalledWith('/adventure/decision/default-user', { optionId: null });
  });

  it('a opção que as ervas não pagam fica desligada, e o dado só aparece com a lamparina', async () => {
    const wrapper = await open(
      camp({
        herbs: 0,
        decision: {
          id: 'trap',
          options: [
            option('light', 'Procurar com luz', { herbs: -3, available: false }),
            option('free', 'Soltar', { risky: true, target: 8 }),
          ],
        },
      }),
    );
    await button(wrapper, 'Pular conversa').trigger('click');
    expect(button(wrapper, 'Procurar com luz').attributes('disabled')).toBeDefined();
    expect(button(wrapper, 'Acender a lamparina').attributes('disabled')).toBeDefined();
    expect(button(wrapper, 'Soltar').text()).toContain('dado 8+');
  });

  it('a escolha da quest só limpa o servidor quando havia uma', async () => {
    const { setQuest } = useAdventure();
    http.get.mockResolvedValue(camp({ quest: null }));
    await setQuest('', 't1');
    expect(http.post).not.toHaveBeenCalled();

    http.post.mockResolvedValue(camp());
    await setQuest('gather', 't1');
    await setQuest('', 't1');
    expect(http.post.mock.calls.map(([path]) => path)).toEqual([
      '/adventure/quest/default-user',
      '/adventure/quest/default-user/clear',
    ]);
  });

  it('com o jogo desligado não há acampamento, e o foco seguinte limpa a quest', async () => {
    useCharacter().snapshot.value = { status: 'disabled' } as any;
    const wrapper = await open(camp());
    expect(wrapper.find('.camp').exists()).toBe(false);

    http.post.mockResolvedValue(camp({ quest: null }));
    await useAdventure().setQuest('hunt', 't1');
    expect(http.post.mock.calls.map(([path]) => path)).toEqual(['/adventure/quest/default-user/clear']);
  });

  it('o seletor troca entre nenhuma, colher e caçar', async () => {
    const wrapper = mount(QuestPicker, { props: { modelValue: '' } });
    await wrapper.findAll('input')[1]!.setValue(true);
    expect(wrapper.emitted('update:modelValue')?.[0]).toEqual(['gather']);
  });
});
