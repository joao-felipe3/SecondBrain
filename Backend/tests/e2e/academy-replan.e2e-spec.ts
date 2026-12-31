import { startE2eApp, type E2eApp } from './support/e2e-app';

interface Module {
  id: string;
  kind: string;
  quickNotes?: string;
  resources: unknown[];
  summaries: unknown[];
}
interface Track {
  id: string;
  modules: Module[];
  prerequisites: { id: string; status: string; warmupModuleId: string | null }[];
}

describe('Academia: o roteiro não joga fora o que a pessoa fez', () => {
  let e2e: E2eApp;

  beforeAll(async () => {
    e2e = await startE2eApp();
  }, 300_000);
  afterAll(() => e2e.stop());

  async function plannedTrack(): Promise<Track> {
    const created = await e2e.http
      .post('/academy/tracks')
      .send({ title: 'Astronomia', topic: 'Sistema solar' })
      .expect(201);
    const { id } = created.body as Track;
    const planned = await e2e.http.post(`/academy/tracks/${id}/plan`).send({}).expect(201);
    return (planned.body as { track: Track }).track;
  }

  it('replanejar mantém links, resumos, notas e os cartões no mesmo módulo', async () => {
    const track = await plannedTrack();
    const base = `/academy/tracks/${track.id}`;
    const [withMaterial, onlyCard] = track.modules.slice(-2) as [Module, Module];
    await e2e.http
      .post(`${base}/modules/${withMaterial.id}/resources`)
      .send({ title: 'NASA', url: 'https://science.nasa.gov/' })
      .expect(201);
    await e2e.http
      .post(`${base}/modules/${withMaterial.id}/summary`)
      .send({ depth: 'eli10' })
      .expect(201);
    await e2e.http
      .patch(`${base}/modules/${withMaterial.id}/notes`)
      .send({ notes: 'minha nota' })
      .expect(200);
    await e2e.http
      .post(`${base}/flashcards`)
      .send({ front: 'Planeta vermelho?', back: 'Marte', moduleId: onlyCard.id })
      .expect(201);

    const replanned = await e2e.http.post(`${base}/plan`).send({ preserveCompleted: true }).expect(201);
    const after = (replanned.body as { track: Track }).track;

    const kept = after.modules.find((mod) => mod.id === withMaterial.id);
    expect(kept?.resources).toHaveLength(1);
    expect(kept?.summaries).toHaveLength(1);
    expect(kept?.quickNotes).toBe('minha nota');
    expect(after.modules.map((mod) => mod.id)).toContain(onlyCard.id);
    expect(after.modules).toHaveLength(track.modules.length);
    const live = new Set(after.modules.map((mod) => mod.id));
    for (const pre of after.prerequisites) {
      if (pre.warmupModuleId) expect(live).toContain(pre.warmupModuleId);
    }
  });

  it('"já domino" tira o aquecimento intocado e mantém o que já tem conteúdo', async () => {
    const track = await plannedTrack();
    const base = `/academy/tracks/${track.id}`;
    const [first, second] = track.prerequisites.filter((pre) => pre.warmupModuleId);

    const known = await e2e.http
      .patch(`${base}/prerequisites/${first.id}`)
      .send({ status: 'known' })
      .expect(200);
    expect((known.body as Track).modules.map((mod) => mod.id)).not.toContain(first.warmupModuleId);

    await e2e.http
      .patch(`${base}/modules/${second.warmupModuleId}/notes`)
      .send({ notes: 'já comecei' })
      .expect(200);
    const skipped = await e2e.http
      .patch(`${base}/prerequisites/${second.id}`)
      .send({ status: 'skipped' })
      .expect(200);
    expect((skipped.body as Track).modules.map((mod) => mod.id)).toContain(second.warmupModuleId);
  });

  it('busca fora do ar vira um aviso claro, não um erro interno', async () => {
    const track = await plannedTrack();
    const base = `/academy/tracks/${track.id}`;
    await e2e.http
      .patch(base)
      .send({ privacy: { allowWebResearch: true } })
      .expect(200);

    const res = await e2e.http.post(`${base}/modules/${track.modules[0].id}/curate`).expect(503);

    expect((res.body as { message: string }).message).toContain('A busca não respondeu');
  });
});
