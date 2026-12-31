/**
 * Prompt da Cozinha para interpretar texto livre de refeição em itens estruturados (Fase 19, item 16).
 * Só é chamado quando a pessoa ligou explicitamente `health_profiles.privacy.allowHealthAi`.
 * O resultado nunca é salvo sem confirmação da pessoa.
 */
export function buildNutritionParseMealPrompt(text: string): string {
  return [
    'Extraia os alimentos e gramas aproximadas do texto em português brasileiro abaixo.',
    'Responda APENAS um JSON array (sem texto fora do JSON) com itens no formato:',
    '[{"name":"string","grams":number,"unitLabel":"string","kcal":number,"proteinG":number,"carbsG":number,"fatG":number,"fiberG":number}]',
    `Texto: "${text.slice(0, 300)}"`,
  ].join('\n');
}
