/** Transforma uma frase em regra Se-Então da Fase 11 (Fase 13, item 1). A pessoa confere antes de salvar. */
export function buildExtractRulePrompt(input: { text: string }): string {
  return [
    'Transforme a frase do usuário numa regra "Se-Então". Escolha só entre os valores listados.',
    '',
    `Frase: "${input.text}"`,
    '',
    'trigger (o "Se"):',
    '- task-postponed: adiou uma tarefa',
    '- time-of-day: chegou um horário (preencha hhmm)',
    '- distraction-streak: distrações seguidas',
    '- low-checkin: energia ou humor baixos',
    '- focus-interrupted: o foco foi interrompido',
    '- dopamine-source: abriu rede social, vídeo curto, jogo, notícia ou loja (preencha category)',
    '- dopamine-quota: chegou perto da cota diária (preencha category)',
    'action (o "Então"):',
    '- suggest-5min-sprint, resume-mission, suggest-decompose, suggest-upkeep, suggest-small-wins, quick-checkin, gentle-nudge, custom-message',
    '- show-intention ou soft-block: só com trigger dopamine-source ou dopamine-quota',
    '',
    'Responda APENAS com JSON válido: {"understood":true,"name":"nome curto","trigger":"...","action":"...","message":"mensagem gentil em português, sem cobrança (até 200 chars)","hhmm":"HH:MM ou vazio","category":"social|short-video|games|news|shopping ou vazio"}.',
    'Se a frase não descrever um gatilho e uma ação, use "understood": false.',
  ].join('\n');
}
