import { buildCatchballQuestionsPrompt } from '../../../../src/ai/prompts/projects/planning.prompts';

const base = { projectName: 'Prova de IA', projectDescription: 'Estudar para a prova' };

describe('buildCatchballQuestionsPrompt com materiais', () => {
  it('inclui o contexto dos materiais e pede perguntas sobre eles', () => {
    const prompt = buildCatchballQuestionsPrompt({
      ...base,
      materialsContext: '<<<MATERIAIS\nBusca em largura\nMATERIAIS>>>',
    });
    expect(prompt).toContain('Busca em largura');
    expect(prompt).toContain('Use os materiais para perguntar');
  });

  it('sem materiais o texto não menciona materiais', () => {
    expect(buildCatchballQuestionsPrompt(base)).not.toContain('materiais');
  });
});
