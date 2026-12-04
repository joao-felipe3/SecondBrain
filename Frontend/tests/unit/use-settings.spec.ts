import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS, resetSettingsState, useSettings } from '~/composables/useSettings';

const http = vi.hoisted(() => ({ get: vi.fn(), patch: vi.fn(), post: vi.fn() }));
vi.mock('~/composables/useApiFetch', () => ({ useApiFetch: () => http }));

beforeEach(() => {
  resetSettingsState();
  window.localStorage.clear();
  http.get.mockReset();
  http.patch.mockReset();
  http.post.mockReset();
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe('useSettings', () => {
  it('antes de carregar, expõe os padrões completos', () => {
    const { settings, effective } = useSettings();
    expect(settings.value).toBeNull();
    expect(effective.value).toEqual(DEFAULT_SETTINGS);
    expect(effective.value).toMatchObject({ wipLimit: 3, pomodoroFocusMin: 25, notifyIdle: false });
  });

  it('completa com os padrões o que o servidor não mandou (conta antiga)', async () => {
    http.get.mockResolvedValue({
      userId: 'u',
      silenceNotifications: true,
      notificationTimeBeforeDueMinutes: 30,
    });
    const { fetchSettings, effective } = useSettings();
    await fetchSettings('u');
    expect(effective.value.silenceNotifications).toBe(true);
    expect(effective.value.notificationTimeBeforeDueMinutes).toBe(30);
    expect(effective.value.wipLimit).toBe(3);
    expect(effective.value.dailyCapacityMinutes).toBe(240);
  });

  it('busca com o userId informado ou, sem ele, o do navegador', async () => {
    http.get.mockResolvedValue({});
    const { fetchSettings } = useSettings();
    await fetchSettings('ana');
    expect(http.get).toHaveBeenLastCalledWith('/settings/ana');
    window.localStorage.setItem('userId', 'beto');
    await fetchSettings();
    expect(http.get).toHaveBeenLastCalledWith('/settings/beto');
  });

  it('o estado é compartilhado entre quem chama useSettings()', async () => {
    http.get.mockResolvedValue({ wipLimit: 7 });
    const a = useSettings();
    const b = useSettings();
    await a.fetchSettings('u');
    expect(b.effective.value.wipLimit).toBe(7);
  });

  it('ensureSettings busca uma vez só, mesmo chamado ao mesmo tempo ou depois', async () => {
    http.get.mockResolvedValue({ wipLimit: 5 });
    const { ensureSettings, effective } = useSettings();
    await Promise.all([ensureSettings('u'), ensureSettings('u'), useSettings().ensureSettings('u')]);
    expect(http.get).toHaveBeenCalledTimes(1);
    await ensureSettings('u');
    expect(http.get).toHaveBeenCalledTimes(1);
    expect(effective.value.wipLimit).toBe(5);
  });

  it('se a busca falha, segue com os padrões e permite tentar de novo', async () => {
    http.get.mockRejectedValueOnce(new Error('fora do ar'));
    const { ensureSettings, effective } = useSettings();
    await ensureSettings('u');
    expect(effective.value).toEqual(DEFAULT_SETTINGS);

    http.get.mockResolvedValueOnce({ wipLimit: 9 });
    await ensureSettings('u');
    expect(http.get).toHaveBeenCalledTimes(2);
    expect(effective.value.wipLimit).toBe(9);
  });

  it('updateSettings manda só o que mudou e guarda a resposta do servidor', async () => {
    http.patch.mockResolvedValue({ wipLimit: 4, pomodoroFocusMin: 50 });
    const { updateSettings, effective } = useSettings();
    const response = await updateSettings('u', { wipLimit: 4, pomodoroFocusMin: 50 });
    expect(http.patch).toHaveBeenCalledWith('/settings/u', { wipLimit: 4, pomodoroFocusMin: 50 });
    expect(response).toEqual({ wipLimit: 4, pomodoroFocusMin: 50 });
    expect(effective.value.pomodoroFocusMin).toBe(50);
  });

  it('se o updateSettings falha, repassa o erro e mantém o estado', async () => {
    http.get.mockResolvedValue({ wipLimit: 2 });
    const { fetchSettings, updateSettings, effective } = useSettings();
    await fetchSettings('u');
    http.patch.mockRejectedValue(new Error('400'));
    await expect(updateSettings('u', { wipLimit: 99 })).rejects.toThrow('400');
    expect(effective.value.wipLimit).toBe(2);
  });

  it('toggleSilenceNotifications chama a rota certa e guarda o resultado', async () => {
    http.post.mockResolvedValue({ silenceNotifications: true });
    const { toggleSilenceNotifications, effective } = useSettings();
    await toggleSilenceNotifications('u');
    expect(http.post).toHaveBeenCalledWith('/settings/u/toggle-silence-notifications');
    expect(effective.value.silenceNotifications).toBe(true);
  });

  it('silenceNotifications lê do estado e só grava depois de carregado', async () => {
    const { silenceNotifications, fetchSettings } = useSettings();
    silenceNotifications.value = true; // ainda sem estado: nada acontece
    expect(silenceNotifications.value).toBe(false);
    http.get.mockResolvedValue({ silenceNotifications: false });
    await fetchSettings('u');
    silenceNotifications.value = true;
    expect(silenceNotifications.value).toBe(true);
  });
});

describe('useSettings: limite de IA do Quick Add', () => {
  it('o padrão é 30 por dia e o que o servidor mandou vale', async () => {
    resetSettingsState();
    expect(DEFAULT_SETTINGS.quickAddAiMaxPerDay).toBe(30);
    http.get.mockResolvedValue({ quickAddAiMaxPerDay: 0 });
    const { fetchSettings, effective } = useSettings();
    await fetchSettings('u');
    expect(effective.value.quickAddAiMaxPerDay).toBe(0); // 0 desliga a IA e não vira o padrão
  });
});
