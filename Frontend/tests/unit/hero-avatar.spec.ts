import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { mount, type VueWrapper } from '@vue/test-utils';
import { nextTick, reactive } from 'vue';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  HERO_FACE_BOX,
  HERO_ITEMS,
  HERO_SLOTS,
  HERO_TIERS,
  layerStyle,
  layersFor,
  levelProgress,
  nextTier,
  portraitStageStyle,
  tierForLevel,
  xpToNextLevel,
} from '~/features/hero/composables/useHeroAvatar';
import { usePlayerStore } from '~/stores/player';
import { resetCharacterState, useCharacter } from '~/composables/useCharacter';
import HeroAvatar from '~/features/hero/components/HeroAvatar.vue';
import HeroPortraitMedallion from '~/features/hero/components/HeroPortraitMedallion.vue';
import HeroCharacterSheet from '~/features/hero/components/HeroCharacterSheet.vue';

const route = reactive({ query: {} as Record<string, string> });
vi.mock('vue-router', () => ({ useRoute: () => route }));

const PUBLIC = resolve(__dirname, '../../public');
let wrapper: VueWrapper | null = null;

beforeEach(() => {
  resetCharacterState();
  setActivePinia(createPinia());
  route.query = {};
});

afterEach(() => {
  wrapper?.unmount();
  wrapper = null;
  document.body.innerHTML = '';
});

describe('manifesto da arte do herói', () => {
  it('tem os tiers em ordem crescente de nível, começando no 1, e todo arquivo existe', () => {
    expect(HERO_TIERS[0]!.minLevel).toBe(1);
    for (let i = 1; i < HERO_TIERS.length; i++) {
      expect(HERO_TIERS[i]!.minLevel).toBeGreaterThan(HERO_TIERS[i - 1]!.minLevel);
    }
    const srcs = [...HERO_TIERS.map((t) => t.src), ...HERO_ITEMS.map((i) => i.src)];
    for (const src of srcs) expect(existsSync(resolve(PUBLIC, `.${src}`)), src).toBe(true);
  });

  it('cada item cai num slot conhecido e dentro da tela do herói', () => {
    for (const item of HERO_ITEMS) {
      expect(HERO_SLOTS).toContain(item.slot);
      const [x0, y0, x1, y1] = item.box;
      expect(x0).toBeGreaterThanOrEqual(0);
      expect(y0).toBeGreaterThanOrEqual(0);
      expect(x1).toBeLessThanOrEqual(1);
      expect(y1).toBeLessThanOrEqual(1);
      expect(x1).toBeGreaterThan(x0);
      expect(y1).toBeGreaterThan(y0);
    }
  });
});

describe('tiers por nível', () => {
  it('escolhe o tier pelo limite de nível, inclusive nos limites', () => {
    expect(tierForLevel(1).id).toBe('aprendiz');
    expect(tierForLevel(4).id).toBe('aprendiz');
    expect(tierForLevel(5).id).toBe('escudeiro');
    expect(tierForLevel(10).id).toBe('aventureiro');
    expect(tierForLevel(19).id).toBe('aventureiro');
    expect(tierForLevel(20).id).toBe('veterano');
    expect(tierForLevel(35).id).toBe('lendario');
    expect(tierForLevel(999).id).toBe('lendario');
  });

  it('nível inválido fica no primeiro tier', () => {
    expect(tierForLevel(0).id).toBe('aprendiz');
    expect(tierForLevel(-3).id).toBe('aprendiz');
  });

  it('anuncia o próximo tier até o último', () => {
    expect(nextTier(3)?.id).toBe('escudeiro');
    expect(nextTier(5)?.id).toBe('aventureiro');
    expect(nextTier(40)).toBeNull();
  });
});

describe('camadas', () => {
  it('sem equipamento é só o tier, ocupando a tela inteira', () => {
    expect(layersFor(1)).toEqual([
      { key: 'tier-aprendiz', src: '/imagens/hero/tier-aprendiz.webp', box: [0, 0, 1, 1], z: 0 },
    ]);
  });

  it('empilha capa atrás do familiar e a arma na frente, qualquer que seja a ordem pedida', () => {
    const keys = layersFor(12, { arma: 'espada-curta', familiar: 'gato-preto', capa: 'manto-azul' }).map(
      (l) => l.key,
    );
    expect(keys).toEqual([
      'tier-aventureiro',
      'capa-manto-azul',
      'familiar-gato-preto',
      'arma-espada-curta',
    ]);
  });

  it('ignora slot vazio, item desconhecido e item no slot errado', () => {
    const layers = layersFor(1, { arma: null, capa: 'nao-existe', familiar: 'espada-curta' });
    expect(layers.map((l) => l.key)).toEqual(['tier-aprendiz']);
  });

  it('usa a versão do item própria do tier quando existe', () => {
    const item = HERO_ITEMS.find((i) => i.id === 'espada-curta')!;
    const original = item.overrides;
    item.overrides = { veterano: { src: '/x/espada-veterano.webp', box: [0.1, 0.5, 0.4, 0.9] } };
    try {
      expect(layersFor(20, { arma: 'espada-curta' })[1]!.src).toBe('/x/espada-veterano.webp');
      expect(layersFor(10, { arma: 'espada-curta' })[1]!.src).toBe(item.src);
    } finally {
      item.overrides = original;
    }
  });

  it('converte a caixa em porcentagens', () => {
    expect(layerStyle([0.25, 0.5, 0.75, 1])).toEqual({
      left: '25%',
      top: '50%',
      width: '50%',
      height: '50%',
    });
  });

  it('o retrato centraliza o rosto num quadro quadrado', () => {
    const s = portraitStageStyle(HERO_FACE_BOX);
    const width = parseFloat(s.width!) / 100; // largura do palco em larguras do quadro
    const left = parseFloat(s.left!) / 100;
    const top = parseFloat(s.top!) / 100;
    const [x0, y0, x1, y1] = HERO_FACE_BOX;
    // centro do rosto, em frações do quadro quadrado
    const cx = left + ((x0 + x1) / 2) * width;
    const cy = top + ((y0 + y1) / 2) * width * 1.5;
    expect(cx).toBeCloseTo(0.5, 5);
    expect(cy).toBeCloseTo(0.5, 5);
    expect(width).toBeGreaterThan(1); // ampliado
  });
});

describe('XP', () => {
  it('a curva provisória cresce com o nível', () => {
    expect(xpToNextLevel(1)).toBe(100);
    expect(xpToNextLevel(10)).toBeGreaterThan(xpToNextLevel(5));
  });

  it('a barra fica entre 0 e 1', () => {
    expect(levelProgress(50, 100)).toBe(0.5);
    expect(levelProgress(150, 100)).toBe(1);
    expect(levelProgress(-5, 100)).toBe(0);
    expect(levelProgress(10, 0)).toBe(0);
  });

  it('o store sobe vários níveis com um ganho grande e guarda a sobra', () => {
    const p = usePlayerStore();
    p.gainXp(xpToNextLevel(1) + xpToNextLevel(2) + 7);
    expect(p.level).toBe(3);
    expect(p.xp).toBe(7);
    expect(p.xpForNext).toBe(xpToNextLevel(3));
    expect(p.leveledUpTo).toBe(3);
  });

  it('equipa trocando o item do mesmo slot e desequipa', () => {
    const p = usePlayerStore();
    p.equip('espada-curta');
    p.equip('manto-azul');
    expect(p.equipped).toEqual({ arma: 'espada-curta', capa: 'manto-azul' });
    p.unequip('arma');
    expect(p.equipped.arma).toBeNull();
    p.equip('nao-existe');
    expect(p.equipped.capa).toBe('manto-azul');
  });

  it('lê nível, itens e humor da URL de inspeção, ignorando valores inválidos', () => {
    const p = usePlayerStore();
    p.applyDebugQuery({
      heroLevel: '20',
      heroEquip: 'arma:espada-curta,capa:xyz',
      heroMood: 'produtivo',
    });
    expect(p.level).toBe(20);
    expect(p.equipped).toEqual({ arma: 'espada-curta' });
    expect(p.mood).toBe('produtivo');
    p.applyDebugQuery({ heroLevel: 'abc', heroMood: 'furioso' });
    expect(p.level).toBe(20);
    expect(p.mood).toBe('produtivo');
  });
});

describe('componentes', () => {
  it('HeroAvatar desenha uma imagem por camada e descreve o herói para leitores de tela', () => {
    wrapper = mount(HeroAvatar, {
      props: { level: 20, equipped: { arma: 'espada-curta' }, mood: 'produtivo' },
    });
    const imgs = wrapper.findAll('img');
    expect(imgs.map((i) => i.attributes('src'))).toEqual([
      '/imagens/hero/tier-veterano.webp',
      '/imagens/hero/items/espada-curta.webp',
    ]);
    expect(wrapper.attributes('aria-label')).toBe('Herói Veterano, nível 20');
    expect(wrapper.find('.hero-aura').exists()).toBe(true);
  });

  it('o medalhão lê a URL de inspeção, mostra o nível e abre a ficha', async () => {
    route.query = { heroLevel: '7' };
    wrapper = mount(HeroPortraitMedallion, { attachTo: document.body });
    await nextTick();
    expect(wrapper.find('.medallion-level').text()).toBe('7');
    expect(wrapper.attributes('aria-label')).toContain('Escudeiro');
    await wrapper.trigger('click');
    expect(usePlayerStore().isSheetOpen).toBe(true);
  });

  it('o medalhão aplica a query que só chega depois da navegação inicial', async () => {
    wrapper = mount(HeroPortraitMedallion, { attachTo: document.body });
    await nextTick();
    expect(wrapper.find('.medallion-level').text()).toBe('1');
    route.query = { heroLevel: '9', heroSheet: '1' };
    await nextTick();
    await nextTick();
    expect(wrapper.find('.medallion-level').text()).toBe('9');
    expect(usePlayerStore().isSheetOpen).toBe(true);
  });

  it('a ficha abre, equipa pelo botão do slot e fecha com Esc', async () => {
    wrapper = mount(HeroCharacterSheet, { attachTo: document.body });
    const p = usePlayerStore();
    p.openSheet();
    await nextTick();
    await nextTick();
    const dialog = document.body.querySelector('.hero-sheet');
    expect(dialog?.getAttribute('role')).toBe('dialog');
    expect(document.body.querySelector('#hero-sheet-title')!.textContent).toBe('Aprendiz');

    // sem a conquista, a espada está bloqueada: só a carta com a condição, sem botão
    const swordCard = () =>
      [...document.body.querySelectorAll<HTMLElement>('.card')].find((c) =>
        c.textContent?.includes('Espada Curta'),
      )!;
    expect(swordCard().classList.contains('is-locked')).toBe(true);
    expect(swordCard().querySelector('.action')).toBeNull();

    // liberada a conquista "Quebra-dragões", a carta oferece Equipar
    useCharacter().snapshot.value = {
      achievements: [
        {
          id: 'hard-5',
          name: 'Quebra-dragões',
          description: 'Concluir 5 tarefas difíceis.',
          unlocked: true,
          at: null,
          current: 5,
          target: 5,
        },
      ],
    } as never;
    await nextTick();
    const sword = swordCard().querySelector<HTMLButtonElement>('.action')!;
    sword.click();
    await nextTick();
    expect(p.equipped.arma).toBe('espada-curta');
    expect(sword.getAttribute('aria-pressed')).toBe('true');
    expect(swordCard().classList.contains('is-equipped')).toBe(true);

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(p.isSheetOpen).toBe(false);
  });

  it('a tecla C abre e fecha a ficha, menos dentro de um campo de texto ou com modificador', async () => {
    wrapper = mount(HeroCharacterSheet, { attachTo: document.body });
    const p = usePlayerStore();
    const press = (init: KeyboardEventInit, target: EventTarget = document) =>
      target.dispatchEvent(new KeyboardEvent('keydown', { key: 'c', bubbles: true, ...init }));

    press({});
    expect(p.isSheetOpen).toBe(true);
    press({});
    expect(p.isSheetOpen).toBe(false);

    press({ ctrlKey: true }); // Ctrl+C é copiar
    expect(p.isSheetOpen).toBe(false);

    const input = document.createElement('input');
    document.body.appendChild(input);
    press({}, input);
    expect(p.isSheetOpen).toBe(false);
    input.remove();
  });

  it('a energia se registra na ficha por níveis, com hora e origem, e marca o nível atual', async () => {
    localStorage.clear();
    wrapper = mount(HeroCharacterSheet, { attachTo: document.body });
    const p = usePlayerStore();
    p.openSheet();
    await nextTick();
    await nextTick();
    const levels = [...document.body.querySelectorAll<HTMLButtonElement>('.level')];
    expect(levels.map((b) => b.querySelector('.level-name')!.textContent)).toEqual([
      'Esgotado',
      'Cansado',
      'Estável',
      'Disposto',
      'Pleno',
    ]);
    levels[3]!.click();
    await nextTick();
    expect(levels[3]!.getAttribute('aria-pressed')).toBe('true');
    expect(levels[0]!.getAttribute('aria-pressed')).toBe('false');
    const saved = JSON.parse(localStorage.getItem('secondbrain:wellbeing:entries')!);
    expect(saved).toHaveLength(1);
    expect(saved[0]).toMatchObject({ kind: 'energy', value: 75, source: 'manual' });
  });

  it('o check-in da ficha muda o humor do herói e marca o botão', async () => {
    wrapper = mount(HeroCharacterSheet, { attachTo: document.body });
    const p = usePlayerStore();
    p.openSheet();
    await nextTick();
    await nextTick();
    const buttons = [...document.body.querySelectorAll<HTMLButtonElement>('.checkin-btn')];
    expect(buttons.map((b) => b.textContent?.trim())).toEqual(['★Produtivo', '●Neutro', '☁Distração']);
    buttons[2]!.click();
    await nextTick();
    await nextTick();
    expect(p.mood).toBe('distracao');
    expect(p.checkedInToday).toBe(true);
    expect(buttons[2]!.getAttribute('aria-pressed')).toBe('true');
    expect(
      document.body.querySelector('#hero-sheet-title')!.closest('.hero-sheet')!.textContent,
    ).toContain('Check-in de hoje feito');
  });

  it('o medalhão lembra do check-in só com o servidor e só se ainda não houve hoje', async () => {
    const p = usePlayerStore();
    wrapper = mount(HeroPortraitMedallion, { attachTo: document.body });
    await nextTick();
    expect(wrapper.find('.medallion-nudge').exists()).toBe(false); // sem servidor: não cobra
    p.synced = true;
    await nextTick();
    expect(wrapper.find('.medallion-nudge').exists()).toBe(true);
    expect(wrapper.attributes('aria-label')).toContain('Sem check-in de humor hoje');
    p.moodAt = new Date().toISOString();
    await nextTick();
    expect(wrapper.find('.medallion-nudge').exists()).toBe(false);
  });
});
