import { beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import CheckInPicker from '~/features/pomodoro/components/CheckInPicker.vue';
import { resetCharacterState, useCharacter } from '~/composables/useCharacter';

const http = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), patch: vi.fn() }));
vi.mock('~/composables/useApiFetch', () => ({ useApiFetch: () => http }));

const base = { status: 'active', level: 1, xp: 0, hp: 100, maxHp: 100, modifiers: [] };

beforeEach(() => {
  setActivePinia(createPinia());
  resetCharacterState();
  http.post.mockReset();
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe('CheckInPicker', () => {
  it('mostra as três opções e marca a de hoje', () => {
    useCharacter().snapshot.value = {
      ...base,
      mood: { value: 'neutral', label: 'Neutro', at: '', today: true, nextInMinutes: 0 },
    } as any;
    const w = mount(CheckInPicker);
    const buttons = w.findAll('.check-in-option');
    expect(buttons.map((b) => b.text())).toEqual(['Produtivo', 'Neutro', 'Distraído']);
    expect(buttons[1]!.attributes('aria-pressed')).toBe('true');
    expect(buttons[0]!.attributes('aria-pressed')).toBe('false');
  });

  it('o check-in de ontem não fica marcado', () => {
    useCharacter().snapshot.value = {
      ...base,
      mood: { value: 'neutral', label: 'Neutro', at: '', today: false, nextInMinutes: 0 },
    } as any;
    const w = mount(CheckInPicker);
    expect(w.findAll('[aria-pressed="true"]')).toHaveLength(0);
  });

  it('marca ao clicar e avisa quem usa', async () => {
    useCharacter().snapshot.value = { ...base, mood: null } as any;
    http.post.mockResolvedValue({
      ...base,
      mood: { value: 'productive', label: 'Produtivo', at: '', today: true, nextInMinutes: 60 },
    });
    const w = mount(CheckInPicker);
    await w.findAll('.check-in-option')[0]!.trigger('click');
    await flushPromises();
    expect(http.post).toHaveBeenCalledWith(expect.stringMatching(/\/check-in$/), { mood: 'productive' });
    expect(w.emitted('checked')).toEqual([['productive']]);
    expect(w.text()).toContain('Dá para marcar de novo em 60 min.');
    expect(w.findAll('.check-in-option').every((b) => b.attributes('disabled') !== undefined)).toBe(
      true,
    );
  });

  it('some com o jogo desligado', () => {
    useCharacter().snapshot.value = { ...base, status: 'disabled', mood: null } as any;
    expect(mount(CheckInPicker).find('.check-in').exists()).toBe(false);
  });
});
