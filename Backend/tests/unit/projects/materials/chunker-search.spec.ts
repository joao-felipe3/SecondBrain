import { chunkPages } from '../../../../src/projects/services/materials/chunker.util';
import { rankByBm25 } from '../../../../src/projects/services/materials/lexical-search.util';

describe('chunkPages', () => {
  it('guarda a página de origem e ignora páginas vazias', () => {
    const chunks = chunkPages(['Redes neurais.', '   ', 'Busca em largura.']);
    expect(chunks).toEqual([
      { page: 1, text: 'Redes neurais.' },
      { page: 3, text: 'Busca em largura.' },
    ]);
  });

  it('quebra páginas longas com sobreposição, sem perder o fim', () => {
    const long = Array.from({ length: 1500 }, (_, i) => `palavra${i}`).join(' ');
    const chunks = chunkPages([long]);
    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks.every((c) => c.page === 1 && c.text.length <= 3200)).toBe(true);
    expect(chunks[chunks.length - 1].text).toContain('palavra1499');
  });
});

describe('rankByBm25', () => {
  const chunks = [
    { text: 'Busca em largura e busca em profundidade em grafos' },
    { text: 'Redes neurais e retropropagação' },
    { text: 'Lógica de primeira ordem' },
  ];

  it('traz primeiro o trecho mais relevante, ignorando acentos', () => {
    expect(rankByBm25(chunks, 'retropropagacao neurais', 2)[0]).toBe(chunks[1]);
  });

  it('não devolve nada sem termo em comum', () => {
    expect(rankByBm25(chunks, 'culinária', 3)).toEqual([]);
  });
});
