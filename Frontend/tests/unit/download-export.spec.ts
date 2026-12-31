import { afterEach, describe, expect, it, vi } from 'vitest';
import { downloadExport, exportErrorMessage } from '~/composables/utils/downloadExport';

const http = vi.hoisted(() => ({ apiRequest: vi.fn(), apiErrorMessage: vi.fn(() => 'Falhou.') }));
vi.mock('~/composables/api/http', () => http);

describe('downloadExport no app Android', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it('entrega o texto ao app, que pergunta onde salvar', async () => {
    const save = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('Capacitor', { Plugins: { Files: { save } } });
    http.apiRequest.mockResolvedValue(new TextEncoder().encode('{"ação":1}').buffer);
    const name = await downloadExport();
    expect(save).toHaveBeenCalledWith({ name, text: '{"ação":1}', type: 'application/json' });
  });

  it('quem cancela fica sabendo que não salvou', async () => {
    const save = vi.fn().mockRejectedValue({ code: 'CANCELLED' });
    vi.stubGlobal('Capacitor', { Plugins: { Files: { save } } });
    http.apiRequest.mockResolvedValue(new ArrayBuffer(0));
    const cause = await downloadExport().catch((error: unknown) => error);
    expect(exportErrorMessage(cause, 'x')).toBe('Você não salvou o arquivo.');
  });

  it('um app antigo pede atualização em vez de fingir que baixou', async () => {
    vi.stubGlobal('Capacitor', { Plugins: {} });
    const cause = await downloadExport().catch((error: unknown) => error);
    expect(exportErrorMessage(cause, 'x')).toContain('Atualize o app');
    expect(http.apiRequest).not.toHaveBeenCalled();
  });
});
