import type { WoopPromptInput } from '../prompt-inputs.types';

/**
 * Monta o prompt do template WOOP (Desejo, Resultado, Obstáculo interno e Plano Se-Então).
 * Função pura: sem dependências de domínio ou NestJS.
 */
export function buildWoopPrompt(input: WoopPromptInput): string {
  const kindLabel = input.targetType === 'project' ? 'Projeto' : 'Tarefa';
  const lines = [
    `Ajude o usuário a preencher um plano WOOP prático e objetivo em português para o seguinte ${kindLabel}:`,
    `- Nome: "${input.targetName}"`,
  ];

  if (input.targetDescription?.trim()) {
    lines.push(`- Contexto: "${input.targetDescription.trim().slice(0, 400)}"`);
  }
  if (input.existingWish?.trim()) {
    lines.push(`- Desejo informado pelo usuário: "${input.existingWish.trim().slice(0, 200)}"`);
  }
  if (input.existingObstacle?.trim()) {
    lines.push(`- Obstáculo citado pelo usuário: "${input.existingObstacle.trim().slice(0, 240)}"`);
  }

  lines.push(
    '',
    'Responda APENAS com JSON válido contendo exatamente estas 5 chaves de texto:',
    '{',
    '  "wish": "desejo claro e alcançável (até 180 chars)",',
    '  "outcome": "melhor resultado concreto ao concluir (até 240 chars)",',
    '  "obstacle": "principal obstáculo interno/comportamental realista (até 240 chars)",',
    '  "planIf": "condição observável de quando o obstáculo surgir, SEM escrever a palavra Se no início (até 160 chars)",',
    '  "planThen": "ação imediata concreta de 2-5 min, SEM escrever a palavra Então no início (até 180 chars)"',
    '}',
  );

  return lines.join('\n');
}
