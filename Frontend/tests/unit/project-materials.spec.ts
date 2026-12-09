import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useProjectMaterials } from '~/features/projects/composables/useProjectMaterials';

const http = vi.hoisted(() => ({ apiRequest: vi.fn() }));
vi.mock('~/composables/api/http', async (orig) => ({
  ...(await orig<typeof import('~/composables/api/http')>()),
  apiRequest: http.apiRequest,
}));

const file = (name: string, size = 10) => new File([new Uint8Array(size)], name);
const made = (name: string) => ({
  _id: name,
  name,
  kind: 'aula',
  sizeBytes: 1,
  status: 'indexado',
  pages: 1,
  chunks: 1,
});

describe('useProjectMaterials', () => {
  beforeEach(() => http.apiRequest.mockReset());

  it('envia como multipart para a rota do projeto e lista o resultado', async () => {
    http.apiRequest.mockResolvedValueOnce(made('aula.pdf'));
    const m = useProjectMaterials(() => 'p1');
    await m.upload([file('aula.pdf')], 'aula');
    const [url, opts] = http.apiRequest.mock.calls[0]!;
    expect(url).toBe('/projects/p1/materials');
    expect(opts.body).toBeInstanceOf(FormData);
    expect((opts.body as FormData).get('kind')).toBe('aula');
    expect(m.materials.value.map((x) => x.name)).toEqual(['aula.pdf']);
  });

  it('recusa formato e tamanho no cliente, sem chamar a API', async () => {
    const m = useProjectMaterials(() => 'p1');
    await m.upload([file('a.exe')], 'outro');
    expect(m.error.value).toContain('PDF, TXT ou MD');
    await m.upload([file('grande.pdf', 16 * 1024 * 1024)], 'outro');
    expect(m.error.value).toContain('15 MB');
    expect(http.apiRequest).not.toHaveBeenCalled();
  });

  it('mostra o erro do servidor e continua com os outros arquivos', async () => {
    http.apiRequest.mockRejectedValueOnce(new Error('falhou')).mockResolvedValueOnce(made('b.md'));
    const m = useProjectMaterials(() => 'p1');
    await m.upload([file('a.pdf'), file('b.md')], 'aula');
    expect(m.materials.value.map((x) => x.name)).toEqual(['b.md']);
  });

  it('remove da lista depois do DELETE', async () => {
    http.apiRequest.mockResolvedValueOnce([made('a.pdf')]).mockResolvedValueOnce(undefined);
    const m = useProjectMaterials(() => 'p1');
    await m.load();
    await m.remove('a.pdf');
    expect(http.apiRequest.mock.calls[1]).toEqual([
      '/projects/p1/materials/a.pdf',
      { method: 'DELETE' },
    ]);
    expect(m.materials.value).toEqual([]);
  });
});
