import type { RpgEntityPromptInput } from '../prompt-inputs.types';

/**
 * Monta o prompt do Gerador de Masmorras (Fase 10, itens 3, 26 e 42): consome contexto estruturado do reino
 * (sem histórico longo) e pede JSON estrito com título medieval e monstro.
 */
export function buildRpgEntityPrompt(input: RpgEntityPromptInput): string {
  const realmLine = input.realmName
    ? `Reino/Projeto: "${input.realmName}" (Facção: ${input.realmFaction ?? 'Ordem Livre'}, Tom: ${input.realmTone ?? 'medieval épico'})`
    : 'Reino/Projeto: Missão Avulsa da Guilda';
  const kindLabel = input.isBoss ? 'Chefe de Fase (Boss)' : 'Encontro comum de Masmorra';
  const desc = input.description?.trim() ? `Descrição: "${input.description.trim().slice(0, 300)}"` : '';

  return [
    'Você é o Mestre do Gerador de Masmorras de um RPG de produtividade em português.',
    'Transforme a tarefa real abaixo em um encontro narrativo consistente com o reino, sem alterar o sentido da missão.',
    realmLine,
    `Tipo: ${kindLabel}`,
    `Tarefa: "${input.taskName.trim().slice(0, 160)}"`,
    desc,
    `Dificuldade: ${input.difficulty}/5 · Pomodoros planejados: ${input.pomodorosPlanned}`,
    '',
    'Responda APENAS um objeto JSON válido com os campos:',
    '- "narrativeTitle": título medieval curto da missão (máx. 120 caracteres)',
    '- "monsterName": nome criativo do inimigo ou desafio (máx. 80 caracteres)',
    '- "monsterType": um de "goblin", "slime", "golem", "boss"',
    '- "flavorText": frase curta de ambientação (máx. 240 caracteres)',
    '- "realmName": nome do reino sugerido se ainda não houver (opcional, máx. 80 caracteres)',
    '- "realmFaction": facção do reino (opcional, máx. 80 caracteres)',
    '- "realmTone": tom narrativo (opcional, máx. 60 caracteres)',
  ]
    .filter(Boolean)
    .join('\n');
}
