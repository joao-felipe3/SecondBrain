import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { flushPromises, mount } from '@vue/test-utils';
import {
  PARTNER_LINES,
  PARTNER_MAP_NOTES,
  PARTNER_REGION_LINES,
  partnerLineFor,
  readPartnerFile,
  resetPartnerCharacter,
  usePartnerCharacter,
} from '~/features/adventure/composables/usePartnerCharacter';
import {
  chapterLines,
  openChapters,
  PARTNER_CHAPTERS,
} from '~/features/adventure/composables/partnerStory';
import { REGIONS, regionOf } from '~/features/adventure/composables/regions';
import PartnerOnTrail from '~/features/adventure/components/PartnerOnTrail.vue';
import PartnerPortraits from '~/features/hero/components/PartnerPortraits.vue';
import PartnerCharacterSettings from '~/features/settings/components/PartnerCharacterSettings.vue';

const http = vi.hoisted(() => ({ request: vi.fn() }));
vi.mock('~/composables/api/http', () => ({
  apiRequest: http.request,
  apiErrorMessage: (_cause: unknown, fallback: string) => fallback,
}));

const sheet = { sheet: 'data:image/webp;base64,UklGRAAAA', frames: 5, fps: 6 };
const art = {
  avatar: 'data:image/webp;base64,UklGRavatar',
  face: 'data:image/webp;base64,UklGRface',
  portrait: 'data:image/webp;base64,UklGRportrait',
  idle: sheet,
  gesture: { ...sheet, frames: 11, fps: 8 },
  anchor: { x: 64, y: 120, width: 42, height: 84 },
};
const piece = (id: string) => `data:image/webp;base64,UklGRflor${id}`;
const accessory = {
  name: 'flor',
  avatar: piece('a'),
  face: piece('f'),
  portrait: piece('p'),
  idle: piece('i'),
  gesture: piece('g'),
};
const lia = { name: 'Lia', lines: ['Oi!'], art };
const packed = (extra: object = {}) =>
  JSON.stringify({ type: 'secondbrain-partner-character', name: 'Lia', art, ...extra });

beforeEach(() => {
  setActivePinia(createPinia());
  resetPartnerCharacter();
  http.request.mockReset();
});

describe('Personagem querido', () => {
  it('alterna uma fala do lugar com uma da pessoa, e a mesma pausa repete a mesma fala', () => {
    expect(partnerLineFor([], 1, 'forest')).toBe(PARTNER_REGION_LINES.forest[0]);
    expect(partnerLineFor(['a', 'b'], 3, 'mines')).toBe(PARTNER_REGION_LINES.mines[1]);
    expect(partnerLineFor([], 2, 'forest')).toBe(PARTNER_LINES[1]);
    expect(partnerLineFor(['a', 'b'], 2, 'forest')).toBe('b');
    expect(partnerLineFor(['a', 'b'], 2, 'mines')).toBe('a');
  });

  it('tem falas e um recado de mapa para cada região', () => {
    for (const id of Object.keys(REGIONS) as (keyof typeof REGIONS)[]) {
      expect(PARTNER_REGION_LINES[id].length, regionOf(id).name).toBeGreaterThan(2);
      expect(PARTNER_MAP_NOTES[id]).toBeTruthy();
    }
  });

  it('tem uma conversa por região, que cabe no limite do servidor e abre a partir do quarto foco', () => {
    const regions = Object.keys(REGIONS) as (keyof typeof REGIONS)[];
    expect(PARTNER_CHAPTERS).toHaveLength(regions.length);
    for (const { text } of PARTNER_CHAPTERS) expect(text.length).toBeLessThan(2000);
    regions.forEach((region, n) => {
      expect(openChapters({ region, focusDone: 3 })).toBe(n);
      expect(openChapters({ region, focusDone: 4 })).toBe(n + 1);
    });
    expect(chapterLines(['', ' '], 1)).toEqual(chapterLines(undefined, 1)); // em branco, vale a do app
  });

  it('pergunta uma vez só ao servidor; sem resposta, tenta de novo depois', async () => {
    const { partner, manifest, load } = usePartnerCharacter();
    http.request.mockRejectedValueOnce(new Error('sem internet'));
    await load();
    expect(partner.value).toBeNull();
    http.request.mockResolvedValue({ partner: lia });
    await load();
    await load();
    expect(http.request).toHaveBeenCalledTimes(2);
    expect(manifest.value).toMatchObject({ frameSize: 128, actions: { idle: { loop: true } } });
  });

  it('só aceita o arquivo certo', () => {
    expect(readPartnerFile(packed())).toEqual({ name: 'Lia', lines: undefined, art });
    for (const text of ['não é json', 'null', '{}', packed({ type: 'outro' }), packed({ art: {} })])
      expect(() => readPartnerFile(text)).toThrow('Este não é um arquivo de personagem.');
  });
});

describe('A cartógrafa na trilha', () => {
  const trail = async (extra: object) => {
    vi.useFakeTimers();
    http.request.mockResolvedValue({ partner: { ...lia, art: { ...art, ...extra } } });
    const wrapper = mount(PartnerOnTrail, {
      props: { zoom: 2, shift: 10, shiftMs: 900 },
      global: { stubs: { ActionSpritePlayer: { props: ['action'], template: '<b>{{ action }}</b>' } } },
    });
    await vi.advanceTimersByTimeAsync(0);
    const after = async (ms: number) => {
      await vi.advanceTimersByTimeAsync(ms);
      return wrapper.find('b').exists() ? wrapper.find('b').text() : null;
    };
    return { wrapper, after };
  };
  afterEach(() => vi.useRealTimers());

  it('chega depois de um tempo, desenha, vai embora e volta para colher', async () => {
    const { wrapper, after } = await trail({ draw: sheet, gather: sheet });
    expect(await after(19_000)).toBeNull();
    expect(await after(1_500)).toBe('idle');
    expect(wrapper.find('.partner-trail').attributes('style')).toContain('--shift: -20px');
    expect(await after(4_000)).toBe('draw');
    expect(await after(45_000)).toBeNull();
    expect(await after(178_000)).toBe('idle');
    expect(await after(2_000)).toBe('gather');
    wrapper.unmount();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('com a caminhada, entra andando, faz a tarefa e vai embora andando, virada para fora', async () => {
    const { wrapper, after } = await trail({ draw: sheet, walk: sheet });
    const fighter = () => wrapper.find('.is-partner').classes();
    expect(await after(20_500)).toBe('walk');
    expect(fighter()).toContain('is-coming');
    expect(await after(7_500)).toBe('idle');
    expect(fighter()).not.toContain('is-coming');
    expect(await after(4_000)).toBe('draw');
    expect(await after(41_500)).toBe('walk');
    expect(fighter()).toContain('is-leaving');
    expect(await after(7_500)).toBeNull();
    expect(await after(180_000)).toBe('walk');
    wrapper.unmount();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('com um arquivo antigo, sem as poses da trilha, não aparece', async () => {
    const { after } = await trail({});
    expect(await after(60_000)).toBeNull();
  });
});

describe('Acessório do personagem querido', () => {
  const dressed = { ...lia, wearing: false, art: { ...art, accessory } };

  it('põe a peça por cima do retrato e do boneco, e guarda', async () => {
    http.request.mockResolvedValue({ partner: dressed });
    const { partner, manifest, load } = usePartnerCharacter();
    await load();
    expect(manifest.value?.actions.idle?.over).toBeUndefined();

    const wrapper = mount(PartnerPortraits, {
      props: { partner: partner.value!, modelValue: true },
      global: { stubs: { teleport: true, HeroAvatar: true } },
    });
    const sources = () => wrapper.findAll('.together-art img').map((img) => img.attributes('src'));
    expect(sources()).toEqual([art.avatar]);

    http.request.mockResolvedValue({ partner: { ...dressed, wearing: true } });
    await wrapper.find('.together-actions button').trigger('click');
    await flushPromises();
    expect(http.request).toHaveBeenLastCalledWith('/partner-character', {
      method: 'PUT',
      body: { name: 'Lia', wearing: true },
    });
    await wrapper.setProps({ partner: partner.value! });
    expect(sources()).toEqual([art.avatar, accessory.avatar]);
    expect(wrapper.find('.together-actions button').text()).toBe('Tirar flor');
    expect(manifest.value?.actions.gesture?.over).toBe(accessory.gesture);
  });

  it('se não guardar, avisa e nada muda; sem acessório, não há botão', async () => {
    const wrapper = mount(PartnerPortraits, {
      props: { partner: dressed, modelValue: true },
      global: { stubs: { teleport: true, HeroAvatar: true } },
    });
    http.request.mockRejectedValue(new Error('sem internet'));
    await wrapper.find('.together-actions button').trigger('click');
    await flushPromises();
    expect(wrapper.find('[role="alert"]').exists()).toBe(true);
    await wrapper.setProps({ partner: lia });
    expect(wrapper.findAll('.together-actions button')).toHaveLength(1);
  });
});

describe('Personagem querido nas Configurações', () => {
  const open = async (partner: object | null) => {
    http.request.mockResolvedValue({ partner });
    const wrapper = mount(PartnerCharacterSettings, { props: { active: true } });
    await flushPromises();
    return wrapper;
  };

  it('lê o arquivo, mostra o rosto e guarda o nome, as falas e a arte', async () => {
    const wrapper = await open(null);
    expect(wrapper.find('form').exists()).toBe(false);
    const input = wrapper.find<HTMLInputElement>('input[type="file"]');
    Object.defineProperty(input.element, 'files', { value: [{ text: async () => packed() }] });
    await input.trigger('change');
    await flushPromises();
    expect(wrapper.find('form .face img').attributes('src')).toBe(art.face);

    await wrapper.find('textarea').setValue('Oi!\n\nVamos?');
    http.request.mockResolvedValue({ partner: lia });
    await wrapper.find('form').trigger('submit');
    await flushPromises();
    expect(http.request).toHaveBeenLastCalledWith('/partner-character', {
      method: 'PUT',
      body: { name: 'Lia', lines: ['Oi!', 'Vamos?'], art },
    });
    expect(wrapper.find('[role="status"]').text()).toBe('Guardado.');
  });

  it('guarda só as conversas reescritas; apagar tudo volta ao texto do app', async () => {
    const wrapper = await open(lia);
    const box = (n: number) => wrapper.findAll<HTMLTextAreaElement>('.story textarea')[n]!;
    expect(box(0).element.value).toBe(PARTNER_CHAPTERS[0]!.text);
    const sent = async () => {
      await wrapper.find('form').trigger('submit');
      await flushPromises();
      return http.request.mock.lastCall![1].body.story;
    };
    expect(await sent()).toBeUndefined();
    await box(1).setValue('Oi!');
    http.request.mockResolvedValue({ partner: { ...lia, story: ['', 'Oi!', '', '', ''] } });
    expect(await sent()).toEqual(['', 'Oi!', '', '', '']);
    await box(1).setValue('');
    http.request.mockResolvedValue({ partner: { ...lia, story: ['', '', '', '', ''] } });
    expect(await sent()).toEqual(['', '', '', '', '']);
    expect(box(1).element.value).toBe(PARTNER_CHAPTERS[1]!.text);
  });

  it('tirar do app pede um segundo toque', async () => {
    const wrapper = await open(lia);
    const remove = () => wrapper.findAll('button').find((b) => b.text().startsWith('Tirar'))!;
    await remove().trigger('click');
    expect(http.request).toHaveBeenCalledTimes(1);
    expect(remove().text()).toBe('Tirar mesmo, com as imagens');
    http.request.mockResolvedValue({ partner: null });
    await remove().trigger('click');
    await flushPromises();
    expect(http.request).toHaveBeenLastCalledWith('/partner-character', { method: 'DELETE' });
    expect(wrapper.find('form').exists()).toBe(false);
  });
});
