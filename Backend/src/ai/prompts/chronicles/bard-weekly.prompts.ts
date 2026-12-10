import type { BardWeeklyPromptInput } from '../prompt-inputs.types';

export function buildBardWeeklyPrompt(input: BardWeeklyPromptInput): string {
  const realms = input.realmSummaries.length
    ? input.realmSummaries.join(' | ')
    : 'Reinos em construção';
  const victories = input.victories.length
    ? input.victories.slice(0, 8).join('; ')
    : 'Pequenos passos constantes na guilda';
  return [
    'Você é o Bardo da Guilda SecondBrain. Escreva uma crônica semanal curta, épica e calorosa em português.',
    `Reinos ativos: ${realms}`,
    `Vitórias recentes: ${victories}`,
    `Streak atual: ${input.currentStreakDays} dias (recorde: ${input.bestStreakDays} dias).`,
    'Responda APENAS com JSON válido no formato: {"title":"...","narrative":"...","highlight":"..."}.',
  ].join('\n');
}
