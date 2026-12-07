import { WBSNodeDto } from '../../../../src/projects/dto/wbs.dto';
import {
  applyDiffs,
  diffFingerprint,
  MAX_DIFFS,
  RawDiff,
  reviewPackages,
  sanitizeDiffs,
} from '../../../../src/projects/services/review/plan-review.util';

const leaf = (id: string, name: string, hours: number, order: number): WBSNodeDto =>
  ({ _id: id, name, level: 2, estimatedHours: hours, order }) as WBSNodeDto;

const tree = (): WBSNodeDto[] => [
  {
    _id: 'e1',
    name: 'Fundamentos',
    level: 1,
    estimatedHours: 60,
    order: 1,
    children: [leaf('p1', 'Busca', 40, 1), leaf('p2', 'Lógica', 20, 2)],
  } as WBSNodeDto,
  {
    _id: 'e2',
    name: 'Aprendizado',
    level: 1,
    estimatedHours: 30,
    order: 2,
    children: [leaf('p3', 'Redes', 30, 1)],
  } as WBSNodeDto,
];

const done = new Map([['p1', 15]]);
const packages = reviewPackages(tree(), done);

const raw = (over: Partial<RawDiff>): RawDiff => ({
  action: 'resize',
  packageId: 'p1',
  hours: 30,
  reason: 'r',
  evidence: 'e',
  ...over,
});

describe('reviewPackages', () => {
  it('lista as folhas com entrega, posição e horas feitas (limitadas às do pacote)', () => {
    expect(packages.map((p) => [p.id, p.deliverable, p.order, p.doneHours])).toEqual([
      ['p1', 'Fundamentos', 1, 15],
      ['p2', 'Fundamentos', 2, 0],
      ['p3', 'Aprendizado', 1, 0],
    ]);
    const capped = reviewPackages(tree(), new Map([['p1', 999]]));
    expect(capped[0].doneHours).toBe(40);
  });
});

describe('sanitizeDiffs', () => {
  it('aceita mudanças válidas e numera', () => {
    const out = sanitizeDiffs(
      [
        raw({}),
        raw({
          action: 'add',
          packageId: undefined,
          name: 'Jogos',
          parentName: 'fundamentos',
          hours: 20,
        }),
        raw({ action: 'remove', packageId: 'p2', hours: undefined }),
        raw({ action: 'reorder', packageId: 'p2', hours: undefined, position: 1 }),
      ],
      packages,
      new Set(),
    );
    expect(out.map((d) => [d.id, d.action, d.decision])).toEqual([
      ['d1', 'resize', 'pending'],
      ['d2', 'add', 'pending'],
      ['d3', 'remove', 'pending'],
      ['d4', 'reorder', 'pending'],
    ]);
  });

  it('guarda o caminho do pacote e as horas de hoje para a tela mostrar', () => {
    const [d] = sanitizeDiffs([raw({ hours: 30 })], packages, new Set());
    expect(d).toMatchObject({ packageName: 'Fundamentos > Busca', fromHours: 40, hours: 30 });
  });

  it('descarta o que não faz sentido', () => {
    const out = sanitizeDiffs(
      [
        raw({ packageId: 'nao-existe' }), // pacote inexistente
        raw({ hours: 200 }), // fora da regra 8/80
        raw({ hours: 40 }), // mesmo valor de hoje
        raw({ action: 'remove', packageId: 'p3', hours: undefined }), // último da entrega
        raw({ action: 'add', packageId: undefined, name: 'X', parentName: 'Inventada', hours: 20 }),
        raw({ action: 'reorder', packageId: 'p1', hours: undefined, position: 5 }), // fora da lista
        raw({ action: 'reorder', packageId: 'p1', hours: undefined, position: 1 }), // já está lá
      ],
      packages,
      new Set(),
    );
    expect(out).toEqual([]);
  });

  it('não repete o que o usuário já recusou nem o duplicado, e limita a quantidade', () => {
    const rejected = new Set([diffFingerprint({ action: 'resize', packageId: 'p1' })]);
    expect(sanitizeDiffs([raw({})], packages, rejected)).toEqual([]);
    const dup = sanitizeDiffs([raw({}), raw({ hours: 25 })], packages, new Set());
    expect(dup).toHaveLength(1);
    const many = Array.from({ length: 20 }, (_, i) =>
      raw({ action: 'add', packageId: undefined, name: `N${i}`, parentName: 'Fundamentos', hours: 10 }),
    );
    expect(sanitizeDiffs(many, packages, new Set())).toHaveLength(MAX_DIFFS);
  });
});

describe('applyDiffs', () => {
  const pending = (over: object) =>
    ({ id: 'd', decision: 'pending', reason: 'r', evidence: 'e', ...over }) as never;

  it('ajusta horas e recalcula a entrega, sem mexer na árvore original', () => {
    const original = tree();
    const { tree: next, applied } = applyDiffs(original, [
      pending({ id: 'd1', action: 'resize', packageId: 'p1', hours: 30 }),
    ]);
    expect(applied).toEqual(['d1']);
    expect(next[0].children![0].estimatedHours).toBe(30);
    expect(next[0].estimatedHours).toBe(50);
    expect(original[0].children![0].estimatedHours).toBe(40);
  });

  it('adiciona um pacote no fim da entrega, remove e reordena', () => {
    const {
      tree: next,
      applied,
      skipped,
    } = applyDiffs(tree(), [
      pending({
        id: 'd1',
        action: 'add',
        name: 'Jogos',
        parentName: 'Fundamentos',
        hours: 20,
        reason: 'lacuna',
      }),
      pending({ id: 'd2', action: 'reorder', packageId: 'p2', position: 1 }),
      pending({ id: 'd3', action: 'remove', packageId: 'p1' }),
    ]);
    expect(applied).toEqual(['d1', 'd2', 'd3']);
    expect(skipped).toEqual([]);
    expect(next[0].children!.map((c) => c.name)).toEqual(['Lógica', 'Jogos']);
    expect(next[0].children!.map((c) => c.order)).toEqual([1, 2]);
    expect(next[0].estimatedHours).toBe(40);
  });

  it('pula a mudança que não cabe mais no plano atual, sem quebrar as outras', () => {
    const { applied, skipped } = applyDiffs(tree(), [
      pending({ id: 'd1', action: 'resize', packageId: 'sumiu', hours: 30 }),
      pending({ id: 'd2', action: 'remove', packageId: 'p3' }), // último da entrega
      pending({ id: 'd3', action: 'resize', packageId: 'p2', hours: 24 }),
    ]);
    expect(skipped).toEqual(['d1', 'd2']);
    expect(applied).toEqual(['d3']);
  });
});
