import {
  buildFallbackSummary,
  buildFallbackTutorReply,
  classifyResourceKind,
  mergeModuleResources,
  normalizeSafeUrl,
  type StudyResourceData,
} from '@src/academy/academy-study.rules';

describe('academy-study.rules (Fase 18, Fatia 2)', () => {
  it('aceita apenas URLs http/https válidas e bloqueia esquemas inseguros', () => {
    expect(normalizeSafeUrl('https://developer.mozilla.org/pt-BR/docs/Web')).toBe(
      'https://developer.mozilla.org/pt-BR/docs/Web',
    );
    expect(normalizeSafeUrl('http://example.com/guia')).toBe('http://example.com/guia');
    expect(normalizeSafeUrl('javascript:alert(1)')).toBeNull();
    expect(normalizeSafeUrl('data:text/html,<h1>x</h1>')).toBeNull();
    expect(normalizeSafeUrl('nota-sem-url')).toBeNull();
    expect(normalizeSafeUrl('')).toBeNull();
  });

  it('classifica o tipo de recurso pelo domínio ou título', () => {
    expect(classifyResourceKind('https://www.youtube.com/watch?v=abc')).toBe('video');
    expect(classifyResourceKind('https://developer.mozilla.org/en-US/docs/JS')).toBe('docs');
    expect(classifyResourceKind('https://pt.wikipedia.org/wiki/Her%C3%A1clito')).toBe('docs');
    expect(classifyResourceKind('https://www.khanacademy.org/math')).toBe('course');
    expect(classifyResourceKind('https://blog.exemplo.dev/post', 'Documentação prática')).toBe('docs');
    expect(classifyResourceKind('https://blog.exemplo.dev/post', 'Introdução rápida')).toBe('article');
  });

  it('faz merge sem duplicar URLs, descartando links inválidos e respeitando limite de 20 itens', () => {
    const existing: StudyResourceData[] = [
      {
        id: 'res-1',
        title: 'MDN',
        url: 'https://developer.mozilla.org/',
        kind: 'docs',
        note: '',
        source: 'manual',
        addedAt: new Date(),
      },
    ];

    const incoming = [
      {
        title: 'Duplicado (case-insensitive)',
        url: 'HTTPS://DEVELOPER.MOZILLA.ORG/',
        kind: 'docs' as const,
        note: '',
        source: 'curation' as const,
      },
      {
        title: 'Link perigoso',
        url: 'javascript:void(0)',
        kind: 'other' as const,
        note: '',
        source: 'curation' as const,
      },
      ...Array.from({ length: 25 }, (_, idx) => ({
        title: `Artigo ${idx + 1}`,
        url: `https://example.org/artigo-${idx + 1}`,
        kind: 'article' as const,
        note: 'Gratuito',
        source: 'curation' as const,
      })),
    ];

    const { merged, addedCount } = mergeModuleResources(existing, incoming);
    expect(merged).toHaveLength(20);
    expect(addedCount).toBe(19);
    expect(merged.some((item) => item.url.startsWith('javascript:'))).toBe(false);
  });

  it('gera resumos de fallback distintos para ELI10, Prático e Aprofundado', () => {
    const base = {
      topic: 'Ownership em Rust',
      moduleTitle: 'Borrow Checker',
      moduleSummary: 'Referências mutáveis e imutáveis.',
      objectives: ['Entender empréstimos'],
    };

    const eli10 = buildFallbackSummary({ ...base, depth: 'eli10' });
    const practical = buildFallbackSummary({ ...base, depth: 'practical' });
    const deep = buildFallbackSummary({ ...base, depth: 'deep' });

    expect(eli10.source).toBe('rule');
    expect(eli10.summary).toContain('jogo de montar');
    expect(practical.summary).toContain('Na prática');
    expect(deep.summary).toContain('nível aprofundado');
    expect(eli10.analogy).not.toBe(deep.analogy);
    expect(eli10.checkQuestion).toContain('Borrow Checker');
  });

  it('gera resposta local do tutor adaptada ao tom socrático e ao modo padrão', () => {
    const socratic = buildFallbackTutorReply({
      tutorName: 'Arquimedes',
      tone: 'socratic',
      topic: 'Cálculo',
      moduleTitle: 'Limites',
      question: 'Por que precisamos de epsilon e delta?',
    });
    expect(socratic.answer).toContain('qual hipótese você já tem');
    expect(socratic.followUpSuggestions.length).toBeGreaterThanOrEqual(2);

    const direct = buildFallbackTutorReply({
      tutorName: 'Mentor',
      tone: 'direct',
      topic: 'Cálculo',
      question: 'O que é derivada?',
    });
    expect(direct.answer).toContain('modo local');
  });
});
