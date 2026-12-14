import type { MonitoringClassifyPromptInput } from '../prompt-inputs.types';

export function buildMonitoringClassifyPrompt(input: MonitoringClassifyPromptInput): string {
  const lines = [
    'Classifique o sinal de contexto sanitizado do usuário em uma das 3 categorias:',
    '- productive: alinhado ao trabalho, estudo, código, escrita ou missão ativa',
    '- neutral: contexto operacional neutro ou ambíguo',
    '- distracted: entretenimento, redes sociais ou dispersão fora da missão',
    '',
    `Sinal sanitizado: "${input.sanitizedText}"`,
  ];

  if (input.appOrSite) lines.push(`App/domínio: ${input.appOrSite}`);
  if (input.activeTaskName) lines.push(`Missão ativa: ${input.activeTaskName}`);
  if (input.activeProjectName) lines.push(`Projeto ativo: ${input.activeProjectName}`);

  if (input.recentCorrections?.length) {
    lines.push('', 'Exemplos corrigidos pelo próprio usuário (use como referência):');
    for (const ex of input.recentCorrections.slice(0, 6)) {
      lines.push(`- "${ex.text}" => ${ex.classification}`);
    }
  }

  lines.push(
    '',
    'Responda APENAS com JSON válido: {"classification":"productive|neutral|distracted","confidence":0.0..1.0,"rationale":"justificativa curta em português (até 140 chars)"}.',
  );
  return lines.join('\n');
}
