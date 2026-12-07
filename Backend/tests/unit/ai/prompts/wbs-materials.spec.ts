import { buildWbsGenerationPrompt } from '../../../../src/ai/prompts/projects/wbs.prompts';
import { PROMPT_CATALOG } from '../../../../src/ai/registry/prompt-catalog';

const smart = {
  specific: 'Passar na prova de IA',
  measurable: 'Nota 7',
  achievable: 'Sim',
  relevant: 'Sim',
  temporal: '30 dias',
};

describe('buildWbsGenerationPrompt com materiais', () => {
  it('inclui o contexto dos materiais e pede as fontes de cada pacote', () => {
    const prompt = buildWbsGenerationPrompt({
      ...smart,
      materialsContext: '<<<MATERIAIS\nBusca em largura (aula.pdf, p.3)\nMATERIAIS>>>',
    });
    expect(prompt).toContain('Busca em largura');
    expect(prompt).toContain('"sources"');
  });

  it('sem materiais o prompt não menciona materiais nem fontes', () => {
    const prompt = buildWbsGenerationPrompt(smart);
    expect(prompt).not.toContain('MATERIAIS');
    expect(prompt).not.toContain('"sources"');
  });

  it('o esquema aceita sources preenchido em um pacote', () => {
    const parsed = PROMPT_CATALOG['projects.wbs-generation'].output.safeParse([
      { name: 'Busca em largura', sources: ['aula.pdf, p.3'] },
    ]);
    expect(parsed.success).toBe(true);
    expect(parsed.success && parsed.data[0].sources).toEqual(['aula.pdf, p.3']);
  });
});
