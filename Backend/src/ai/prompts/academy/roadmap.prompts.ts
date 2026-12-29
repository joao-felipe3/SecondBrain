export interface AcademyRoadmapPromptInput {
  topic: string;
  goal: string;
  background: string;
  weeklyHours: number;
  tone: 'socratic' | 'direct' | 'practical' | 'gentle';
  complexity: 'beginner' | 'intermediate' | 'advanced';
  completedHistory: string[];
}

const TONE_GUIDE: Record<AcademyRoadmapPromptInput['tone'], string> = {
  socratic: 'socrático (provoca reflexão com perguntas guiadas)',
  direct: 'direto e objetivo (sem rodeios)',
  practical: 'prático (orientado a exercícios concretos e exemplos)',
  gentle: 'acolhedor e gradual (passos curtos sem sobrecarga)',
};

const COMPLEXITY_GUIDE: Record<AcademyRoadmapPromptInput['complexity'], string> = {
  beginner: 'iniciante (construir vocabulário e intuição antes de rigor)',
  intermediate: 'intermediário (conectar conceitos e aplicar em projetos reais)',
  advanced: 'avançado (trade-offs, casos de borda e domínio profundo)',
};

export function buildAcademyRoadmapPrompt(input: AcademyRoadmapPromptInput): string {
  const backgroundLine = input.background
    ? `Base atual declarada pelo estudante: "${input.background}".`
    : 'O estudante optou por não informar ou não compartilhar a base prévia; avalie pré-requisitos essenciais com cautela.';

  const historyLine = input.completedHistory.length
    ? `Módulos já concluídos nesta trilha (não repita): ${input.completedHistory.join('; ')}.`
    : 'Nenhum histórico anterior compartilhado.';

  return [
    'Você é um arquiteto pedagógico da Academia dos Sábios (SecondBrain). Responda em português do Brasil.',
    `Tema de estudo: "${input.topic}".`,
    input.goal
      ? `Objetivo do estudante: "${input.goal}".`
      : 'Objetivo: dominar o tema de forma estruturada.',
    backgroundLine,
    historyLine,
    `Ritmo semanal disponível: ${input.weeklyHours} hora(s)/semana.`,
    `Tom do tutor: ${TONE_GUIDE[input.tone]}.`,
    `Nível de profundidade: ${COMPLEXITY_GUIDE[input.complexity]}.`,
    '',
    'TAREFA:',
    '1. Liste de 2 a 5 pré-requisitos essenciais em "prerequisites". Para cada um, indique "needsWarmup": true quando a base atual sugerir que um módulo curto de aquecimento ajuda a evitar frustração.',
    '2. Monte de 4 a 8 módulos sequenciais em "modules" (sem repetir os de aquecimento já marcados em prerequisites; os de aquecimento serão inseridos automaticamente antes).',
    '3. Cada módulo deve ter "kind" ("core" para conceito/estrutura ou "practice" para exercício/revisão), "estimatedMinutes" entre 20 e 120 (realista para o ritmo semanal) e de 2 a 4 "objectives" curtos e verificáveis.',
    '',
    'Responda APENAS com JSON válido no formato exato:',
    '{"prerequisites":[{"topic":"...","reason":"...","needsWarmup":true,"warmupTitle":"Aquecimento: ...","warmupMinutes":30}],"modules":[{"title":"...","summary":"...","kind":"core","estimatedMinutes":45,"objectives":["...","..."]}]}',
  ].join('\n');
}
