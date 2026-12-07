import { describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import { inlineParts, researchBlocks } from '~/features/projects/composables/researchText';
import ResearchText from '~/features/projects/components/ResearchText.vue';

const SAMPLE = `**1. Método recomendado por especialistas e pesquisa**
* **Ordem dos assuntos:** Foco na transição do input para o output.
* **Revisão espaçada (Spaced Repetition):** Essencial para fixação.
  - sub-item com *itálico solto*
Um parágrafo normal com **destaque** no meio.`;

describe('researchBlocks', () => {
  it('título em negrito, listas com negrito e parágrafo viram blocos', () => {
    const blocks = researchBlocks(SAMPLE);
    expect(blocks.map((b) => b.type)).toEqual(['heading', 'bullet', 'bullet', 'bullet', 'paragraph']);
    expect(blocks[0]!.parts.map((p) => p.text).join('')).toBe(
      '1. Método recomendado por especialistas e pesquisa',
    );
    expect(blocks[1]!.parts[0]).toEqual({ text: 'Ordem dos assuntos:', bold: true });
    expect(blocks[3]).toMatchObject({ type: 'bullet', level: 1 });
  });

  it('nenhum asterisco sobra na tela', () => {
    const shown = researchBlocks(SAMPLE)
      .flatMap((b) => b.parts.map((p) => p.text))
      .join(' ');
    expect(shown).not.toContain('*');
  });

  it('linhas vazias somem e texto vazio dá lista vazia', () => {
    expect(researchBlocks('')).toEqual([]);
    expect(researchBlocks('a\n\n\nb')).toHaveLength(2);
  });

  it('inlineParts alterna negrito', () => {
    expect(inlineParts('a **b** c')).toEqual([
      { text: 'a ', bold: false },
      { text: 'b', bold: true },
      { text: ' c', bold: false },
    ]);
  });
});

describe('ResearchText', () => {
  it('desenha elementos, sem injetar HTML do texto', () => {
    const wrapper = mount(ResearchText, {
      props: { text: '**Título**\n* item <img src=x onerror=alert(1)> fim' },
    });
    expect(wrapper.find('h5').text()).toBe('Título');
    expect(wrapper.find('img').exists()).toBe(false);
    expect(wrapper.find('.rt-bullet').text()).toContain('<img src=x onerror=alert(1)>');
  });
});
