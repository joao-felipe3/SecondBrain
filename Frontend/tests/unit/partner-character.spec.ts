import { beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import {
  PARTNER_LINES,
  partnerLineFor,
  readPartnerFile,
  resetPartnerCharacter,
  usePartnerCharacter,
} from '~/features/adventure/composables/usePartnerCharacter';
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
const lia = { name: 'Lia', lines: ['Oi!'], art };
const packed = (extra: object = {}) =>
  JSON.stringify({ type: 'secondbrain-partner-character', name: 'Lia', art, ...extra });

beforeEach(() => {
  resetPartnerCharacter();
  http.request.mockReset();
});

describe('Personagem querido', () => {
  it('a mesma pausa repete a mesma fala, e as falas da pessoa vêm antes das do app', () => {
    expect(partnerLineFor([], 3)).toBe(PARTNER_LINES[3]);
    expect(partnerLineFor([], PARTNER_LINES.length)).toBe(PARTNER_LINES[0]);
    expect(partnerLineFor(['a', 'b'], 3)).toBe('b');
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
    expect(wrapper.find('form img').attributes('src')).toBe(art.face);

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
