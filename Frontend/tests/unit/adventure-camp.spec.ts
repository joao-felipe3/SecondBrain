import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import AdventureCamp from '~/features/adventure/components/AdventureCamp.vue';
import QuestPicker from '~/features/adventure/components/QuestPicker.vue';
import {
  resetAdventureState,
  useAdventure,
  type AdventureView,
} from '~/features/adventure/composables/useAdventure';
import { resetCharacterState, useCharacter } from '~/composables/useCharacter';

import {
  PARTNER_HOME_LINE,
  PARTNER_LINES,
  PARTNER_MAP_NOTES,
  resetPartnerCharacter,
} from '~/features/adventure/composables/usePartnerCharacter';

const http = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
const request = vi.hoisted(() => vi.fn());
vi.mock('~/composables/api/http', async (original) => ({
  ...(await original<typeof import('~/composables/api/http')>()),
  apiRequest: request,
}));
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
  region: 'forest',
  nextRegion: null,
  stock: 0,
  stockCap: null,
  lampHelps: false,
  focusDone: 2,
  length: 8,
  herbs: 4,
  herbCap: null,
  potions: 0,
  marks: [],
  bonds: { bram: 1, nara: 0 },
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
    omen: null,
    options: [option('help', 'Ajudar', { herbs: -2 }), option('keep', 'Guardar')],
  },
  ending: null,
  ...extra,
});

async function open(view: AdventureView) {
  http.get.mockResolvedValue(view);
  // o Mapa de Destinos vai para o `body`; no teste ele fica dentro do componente
  const wrapper = mount(AdventureCamp, { global: { stubs: { teleport: true } } });
  await flushPromises();
  return wrapper;
}
const button = (wrapper: Awaited<ReturnType<typeof open>>, text: string) =>
  wrapper.findAll('button').find((b) => b.text().startsWith(text))!;

// o acampamento relê o servidor até 5 s depois de abrir: um esquecido aberto mexeria no teste seguinte
enableAutoUnmount(afterEach);
beforeEach(() => {
  setActivePinia(createPinia()); // o acampamento lê o familiar equipado
  resetAdventureState();
  resetCharacterState();
  resetPartnerCharacter();
  request.mockReset().mockResolvedValue({ partner: null });
  http.get.mockReset();
  http.post.mockReset();
});

describe('Personagem querido no acampamento', () => {
  const sheet = { sheet: 'data:image/webp;base64,UklGRAAAA', frames: 5, fps: 6 };
  const partner = {
    name: 'Lia',
    lines: [],
    art: {
      avatar: sheet.sheet,
      face: sheet.sheet,
      portrait: sheet.sheet,
      idle: sheet,
      gesture: sheet,
      anchor: { x: 64, y: 120, width: 42, height: 84 },
    },
  };
  const quiet = { decision: null, camp: { ...camp().camp!, scene: null } };

  it('senta com o grupo e só fala quando nada espera resposta', async () => {
    request.mockResolvedValue({ partner });
    const wrapper = await open(camp());
    expect(wrapper.findAll('.is-visitor')).toHaveLength(2); // Agda e Lia
    expect(wrapper.find('.camp-partner').exists()).toBe(false); // a história ainda está falando
    await button(wrapper, 'Pular conversa').trigger('click');
    expect(wrapper.find('.camp-partner').exists()).toBe(false); // há uma escolha na tela

    resetAdventureState();
    const calm = await open(camp(quiet));
    expect(calm.find('.camp-partner .camp-face img').attributes('src')).toBe(partner.art.portrait);
    expect(calm.find('.camp-partner').text()).toContain('Lia');
    expect(calm.find('.camp-partner').text()).toContain(PARTNER_LINES[1]);
  });

  it('deixa um recado no mapa por região terminada', async () => {
    request.mockResolvedValue({ partner });
    const wrapper = await open(camp({ ...quiet, region: 'swamp' }));
    await button(wrapper, 'Mapa').trigger('click');
    const notes = wrapper.findAll('.camp-notes li').map((note) => note.text());
    expect(notes).toEqual([
      `Floresta: ${PARTNER_MAP_NOTES.forest}`,
      `Minas: ${PARTNER_MAP_NOTES.mines}`,
    ]);

    resetAdventureState();
    const first = await open(camp(quiet));
    await button(first, 'Mapa').trigger('click');
    expect(first.find('.camp-notes').exists()).toBe(false);
  });

  it('no fim da campanha, os dois voltam para casa em qualquer final; no das outras regiões, não', async () => {
    const withEnding = {
      ...partner,
      art: { ...partner.art, ending: 'data:image/webp;base64,UklGRfim' },
    };
    request.mockResolvedValue({ partner: withEnding });
    const over = (region: AdventureView['region'], id: string) =>
      camp({
        ...quiet,
        region,
        focusDone: 8,
        camp: { ...quiet.camp, focus: 8 },
        ending: {
          id,
          relic: 'O elmo',
          companions: [],
          lines: [
            { who: 'narrador', text: 'O elmo cai.' },
            { who: 'agda', text: 'Acabou.' },
          ],
        },
      });
    for (const id of ['um', 'outro']) {
      resetAdventureState();
      const wrapper = await open(over('salao', id));
      expect(wrapper.find('.camp-home').exists()).toBe(false); // a história fala primeiro
      await button(wrapper, 'Pular conversa').trigger('click');
      expect(wrapper.find('.camp-home img').attributes('src')).toBe(withEnding.art.ending);
      expect(wrapper.find('.camp-scene').exists()).toBe(false);
      expect(wrapper.find('.camp-partner').text()).toContain(PARTNER_HOME_LINE);
    }
    resetAdventureState();
    const forest = await open(over('forest', 'um'));
    await button(forest, 'Pular conversa').trigger('click');
    expect(forest.find('.camp-home').exists()).toBe(false);
  });

  it('comenta a decisão tomada sem pedir nenhum toque; pausa pulada não é cobrada', async () => {
    request.mockResolvedValue({ partner });
    const decided = (decider: 'bram' | null, marks: string[]) =>
      camp({
        decision: null,
        marks,
        camp: {
          ...quiet.camp,
          decision: 'voice',
          outcome: { text: 'Pronto.', roll: null, success: true, decider, remembers: null },
        },
      });
    const said = async (view: AdventureView) => {
      resetAdventureState();
      return (await open(view)).find('.camp-partner p').text();
    };
    expect(await said(decided(null, ['nara']))).toContain('Ela estava lá');
    expect(await said(decided(null, ['sino']))).toContain('A vila dormiu');
    expect(await said(decided('bram', ['nara']))).toContain('A guilda cuidou dessa');
  });

  it('a conversa é opcional, espera quem não ouviu e só conta quando chega ao fim', async () => {
    const story = ['(Noite.)\nOi!\n\nVamos?'];
    request.mockResolvedValue({ partner: { ...partner, story } });
    const early = await open(camp({ ...quiet, focusDone: 3 }));
    expect(button(early, 'Conversar')).toBeUndefined();

    resetAdventureState();
    const wrapper = await open(camp({ ...quiet, region: 'mines', focusDone: 1, nextRegion: 'swamp' }));
    await button(wrapper, 'Conversar com Lia').trigger('click');
    expect(wrapper.find('.talk').text()).toContain('A primeira folha');
    expect(wrapper.find('.talk p.is-narration').text()).toBe('Noite.');
    expect(button(wrapper, 'Seguir para')).toBeDefined(); // a campanha não espera por ela
    await button(wrapper, 'Continuar').trigger('click');
    await button(wrapper, 'Depois').trigger('click');
    expect(http.post).not.toHaveBeenCalled();

    await button(wrapper, 'Conversar com Lia').trigger('click');
    await button(wrapper, 'Continuar').trigger('click');
    await button(wrapper, 'Continuar').trigger('click');
    http.post.mockResolvedValue(
      camp({ ...quiet, region: 'mines', focusDone: 1, partnerTalks: 1, nextRegion: 'swamp' }),
    );
    await button(wrapper, 'Terminar conversa').trigger('click');
    await flushPromises();
    expect(http.post.mock.calls[0]![0]).toContain('/adventure/partner-talk/');
    expect(http.post.mock.calls[0]![1]).toEqual({ chapter: 1 });
    expect(button(wrapper, 'Conversar')).toBeUndefined(); // a das Minas ainda não chegou

    // no mapa, a que já foi ouvida abre de novo sem contar outra vez
    await button(wrapper, 'Mapa').trigger('click');
    await button(wrapper, 'A primeira folha').trigger('click');
    for (const label of ['Continuar', 'Continuar', 'Terminar'])
      await button(wrapper, label).trigger('click');
    expect(http.post).toHaveBeenCalledTimes(1);
    expect(button(wrapper, 'A primeira folha')).toBeDefined();
  });

  it('sem personagem, o acampamento é o de sempre', async () => {
    const wrapper = await open(camp(quiet));
    expect(wrapper.find('.camp-partner').exists()).toBe(false);
  });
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
        camp: {
          ...camp().camp!,
          outcome: {
            text: 'Ele anda.',
            roll: null,
            success: true,
            decider: null,
            remembers: 'Tomé vai se lembrar disso.',
          },
        },
      }),
    );
    await button(wrapper, 'Ajudar').trigger('click');
    await flushPromises();

    expect(http.post).toHaveBeenCalledWith('/adventure/decision/default-user', { optionId: 'help' });
    expect(wrapper.text()).toContain('Ele anda.');
    expect(wrapper.text()).toContain('Tomé vai se lembrar disso.');
  });

  it('o mapa mostra onde você está, e só a lamparina revela o risco dos caminhos', async () => {
    const wrapper = await open(camp());
    await button(wrapper, 'Mapa').trigger('click');

    expect(wrapper.text()).toContain('Você está em: O batedor ferido. 2 de 8 trechos revelados.');
    expect(wrapper.text()).toContain('Ajudar: no escuro');
    expect(wrapper.findAll('.map-stop.is-known')).toHaveLength(2);

    // com o mapa aberto, a conversa e a lamparina esperam
    expect(wrapper.text()).not.toContain('Pular conversa');
    await button(wrapper, 'Fechar mapa').trigger('click');
    await button(wrapper, 'Pular conversa').trigger('click');
    const lit = camp({
      lampLit: true,
      decision: {
        id: 'scout',
        omen: null,
        options: [
          option('help', 'Ajudar', { risky: false }),
          option('keep', 'Guardar', { risky: true, target: 8 }),
        ],
      },
    });
    http.post.mockResolvedValue(lit);
    // o acampamento relê o servidor pouco depois de abrir, e lá a lamparina também está acesa
    http.get.mockResolvedValue(lit);
    await button(wrapper, 'Acender a lamparina').trigger('click');
    await flushPromises();
    await button(wrapper, 'Mapa').trigger('click');

    expect(wrapper.text()).toContain('Ajudar: sem risco');
    expect(wrapper.text()).toContain('Guardar: dado 8+');
  });

  it('uma leitura que começou antes da ação não desfaz o que a ação trouxe', async () => {
    const wrapper = await open(camp());
    await button(wrapper, 'Pular conversa').trigger('click');
    let answer!: (view: AdventureView) => void;
    http.get.mockReturnValue(new Promise<AdventureView>((resolve) => (answer = resolve)));
    const reading = useAdventure().load();
    http.post.mockResolvedValue(camp({ lampLit: true }));
    await button(wrapper, 'Acender a lamparina').trigger('click');
    await flushPromises();

    answer(camp());
    await reading;

    expect(useAdventure().view.value?.lampLit).toBe(true);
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

  it('numa decisão importante, deixar passar avisa primeiro e só entrega no segundo toque', async () => {
    const wrapper = await open(camp({ decision: { ...camp().decision!, weighty: true } }));
    await button(wrapper, 'Pular conversa').trigger('click');
    expect(wrapper.text()).toContain('Decisão importante');
    await button(wrapper, 'Deixar passar').trigger('click');
    expect(wrapper.text()).toContain('pode custar um companheiro');
    expect(http.post).not.toHaveBeenCalledWith('/adventure/decision/default-user', { optionId: null });
    await button(wrapper, 'Entregar a escolha à guilda').trigger('click');
    expect(http.post).toHaveBeenCalledWith('/adventure/decision/default-user', { optionId: null });
  });

  it('a opção que as ervas não pagam fica desligada, e o dado só aparece com a lamparina', async () => {
    const wrapper = await open(
      camp({
        herbs: 0,
        decision: {
          id: 'trap',
          omen: null,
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

  it('pausa pulada diz quem decidiu', async () => {
    const wrapper = await open(
      camp({
        decision: null,
        camp: {
          ...camp().camp!,
          outcome: {
            text: 'Brasa segue em frente.',
            roll: null,
            success: true,
            decider: 'brasa',
            remembers: null,
          },
        },
      }),
    );
    await button(wrapper, 'Pular conversa').trigger('click');
    expect(wrapper.find('.camp-outcome').text()).toContain('Brasa decidiu.');
    expect(wrapper.find('.camp-remembers').exists()).toBe(false);
  });

  it('o presságio vem antes das escolhas, e só é vislumbre com a lamparina', async () => {
    const decision = { id: 'voice', omen: 'Brasa mia e não escolhe.', options: [] };
    const dark = await open(camp({ decision }));
    await button(dark, 'Pular conversa').trigger('click');
    expect(dark.find('.camp-omen').text()).toBe('Brasa mia e não escolhe.');

    resetAdventureState();
    const lit = await open(camp({ decision, lampLit: true }));
    await button(lit, 'Pular conversa').trigger('click');
    expect(lit.find('.camp-omen').text()).toContain('Vislumbre:');
  });

  it('com a bolsa cheia, diz que nada coube em vez de "+0"', async () => {
    const full = { ...camp().camp!, herbsGained: 0, bagFull: true };
    // as ervas gastas depois do saque não mudam o que se disse dele
    const wrapper = await open(camp({ herbs: 3, herbCap: 6, camp: full }));
    await button(wrapper, 'Pular conversa').trigger('click');
    expect(wrapper.text()).toContain('Bolsa cheia');
    expect(wrapper.text()).not.toContain('+0 ervas');
    expect(wrapper.text()).toContain('Ervas: 3/6');

    resetAdventureState();
    const unlucky = await open(camp({ herbCap: 6, camp: { ...camp().camp!, herbsGained: 0 } }));
    await button(unlucky, 'Pular conversa').trigger('click');
    expect(unlucky.text()).toContain('Nenhuma erva nova desta vez');
  });

  it('os laços aparecem pelo nome, e só de quem já foi encontrado', async () => {
    const before = await open(camp({ length: 12, focusDone: 6 }));
    expect(before.findAll('.camp-bond')).toHaveLength(0);

    resetAdventureState();
    const bonds = { bram: 3, nara: 1 };
    const after = await open(camp({ length: 12, focusDone: 10, marks: ['nara'], bonds }));
    expect(after.findAll('.camp-bond').map((b) => b.text())).toEqual(['Bram: Leal', 'Nara: Cauteloso']);
  });

  it('no fim da região o Mapa de Destinos abre, e o epílogo não se repete depois', async () => {
    const ending = {
      id: 'empty-chair',
      relic: 'O badalo',
      companions: ['bram'],
      lines: [{ who: 'narrador' as const, text: 'O sino volta a tocar.' }],
    };
    const later = await open(
      camp({
        length: 12,
        focusDone: 13,
        marks: ['frieza', 'sino'],
        ending,
        decision: null,
        camp: { ...camp().camp!, focus: 13, scene: null },
      }),
    );
    expect(later.text()).not.toContain('O sino volta a tocar.');

    await button(later, 'Mapa de Destinos').trigger('click');
    expect(later.text()).toContain('Você deixou o goblin preso');
    expect(later.text()).toContain('Laço com Bram');
    expect(later.text()).not.toContain('Laço com Nara');
  });

  it('antes do fim não há Mapa de Destinos', async () => {
    const wrapper = await open(camp({ length: 12 }));
    expect(button(wrapper, 'Mapa de Destinos')).toBeUndefined();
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

  it('terminada a floresta, oferece seguir para as minas', async () => {
    const wrapper = await open(camp({ nextRegion: 'mines', decision: null }));
    await button(wrapper, 'Pular conversa').trigger('click');
    http.post.mockResolvedValue(camp({ region: 'mines', quest: null, camp: null }));
    await button(wrapper, 'Seguir para as Minas').trigger('click');
    await flushPromises();
    expect(http.post).toHaveBeenCalledWith(expect.stringMatching(/^\/adventure\/travel\//), undefined);
  });

  it('nas minas, mostra o minério, o custo das opções e a lamparina fora das decisões', async () => {
    const wrapper = await open(
      camp({
        region: 'mines',
        length: 22,
        focusDone: 16,
        stock: 5,
        stockCap: 8,
        lampHelps: true,
        bonds: { bram: 2, nara: 2, gloin: 3 },
        decision: null,
        camp: {
          focus: 16,
          herbsGained: 0,
          stockGained: 3,
          scene: { title: 'A greve', lines: [{ who: 'gloin', text: 'Peça a eles.' }], boss: false },
          outcome: null,
        },
      }),
    );
    expect(wrapper.text()).toContain('Minas 16/22');
    expect(wrapper.text()).toContain('+3 de minério');
    expect(wrapper.text()).toContain('Minério: 5/8');
    expect(wrapper.text()).toContain('Acender a lamparina');
    expect(wrapper.text()).toContain('Gloin:');
    expect(wrapper.find('.camp-face').attributes('src')).toBe('/sprites/people/gloin/portrait.webp');
  });
});
