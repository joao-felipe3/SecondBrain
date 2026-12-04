import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_USER_ID, USER_ID_KEY, getUserId } from '~/composables/utils/userId';

afterEach(() => {
  window.localStorage.clear();
  vi.restoreAllMocks();
});

describe('getUserId', () => {
  it('usa o default-user quando não há id guardado', () => {
    expect(getUserId()).toBe('default-user');
    expect(DEFAULT_USER_ID).toBe('default-user');
  });

  it('usa o id guardado no localStorage', () => {
    window.localStorage.setItem(USER_ID_KEY, 'ana');
    expect(getUserId()).toBe('ana');
  });

  it('trata id vazio como ausente', () => {
    window.localStorage.setItem(USER_ID_KEY, '');
    expect(getUserId()).toBe('default-user');
  });

  it('volta ao default quando o localStorage está bloqueado', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('bloqueado');
    });
    expect(getUserId()).toBe('default-user');
  });
});
