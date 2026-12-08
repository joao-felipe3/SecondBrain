import { agentFeedbackBlock } from './agent-feedback';
/**
 * Pure prompt builder functions for the Planning/Catchball domain.
 * No NestJS decorators, no side effects — only string construction.
 */

/** Dimensões do SMART cobertas pelas perguntas, na ordem em que são feitas. */
export const CATCHBALL_DIMENSIONS = [
  'Específico: o que exatamente será entregue ou alcançado',
  'Mensurável: como medir o progresso e o sucesso (números, indicadores, marcos)',
  'Atingível: recursos, conhecimento e restrições atuais que afetam a viabilidade',
  'Relevante: por que isso importa e qual resultado ou benefício se espera',
  'Temporal: prazo final e marcos intermediários',
  'Capacidade: quantas horas por semana é possível dedicar',
] as const;

export function buildCatchballQuestionsPrompt(projectData: {
  projectName: string;
  projectDescription: string;
  shortTermGoal?: string;
  midTermGoal?: string;
  longTermGoal?: string;
  materialsContext?: string;
}): string {
  const goalsContext: string[] = [];
  if (projectData.shortTermGoal) goalsContext.push(`Curto prazo: ${projectData.shortTermGoal}`);
  if (projectData.midTermGoal) goalsContext.push(`Médio prazo: ${projectData.midTermGoal}`);
  if (projectData.longTermGoal) goalsContext.push(`Longo prazo: ${projectData.longTermGoal}`);

  const dimensions = CATCHBALL_DIMENSIONS.map((dimension, i) => `${i + 1}. ${dimension}`).join('\n');

  return `Você é um consultor de planejamento especializado em metas SMART e na técnica Catchball (Hoshin Kanri).

Informações do projeto:
Nome: "${projectData.projectName}"
Descrição: "${projectData.projectDescription}"
${goalsContext.length > 0 ? `Objetivos já definidos:\n${goalsContext.join('\n')}` : 'Objetivos já definidos: nenhum'}
${
  projectData.materialsContext
    ? `
${projectData.materialsContext}
Use os materiais para perguntar sobre o que realmente importa neles (conteúdo, provas, lacunas), sem copiar trechos.
`
    : ''
}
Sua tarefa é criar perguntas para refinar este projeto em um objetivo SMART. Faça UMA pergunta para cada dimensão abaixo, nesta ordem:
${dimensions}

Regras:
- Adapte o conteúdo e o vocabulário ao TIPO de projeto (software, estudo, saúde, finanças, trabalho, vida pessoal etc.). Não use jargão de software (stakeholders, integrações, funcionalidades) se o projeto não for desse tipo.
- Cada pergunta deve se referir a elementos concretos deste projeto (nome, descrição ou objetivos) sempre que fizer sentido.
- Não pergunte o que a descrição ou os objetivos já respondem; aprofunde o que ainda falta saber.
- Cada pergunta deve poder ser respondida em 1 a 3 frases, em português do Brasil, em tom direto.

Retorne APENAS um array JSON com as ${CATCHBALL_DIMENSIONS.length} perguntas, sem texto adicional:
["pergunta 1", "pergunta 2", "pergunta 3", "pergunta 4", "pergunta 5", "pergunta 6"]`;
}

export function buildSuggestAnswerPrompt(params: {
  questionIndex: number;
  question: string;
  projectContext: string;
  previousAnswers: string[];
}): string {
  const previousContext =
    params.previousAnswers.length > 0
      ? `\n\nRespostas anteriores do usuário:\n${params.previousAnswers.map((ans, i) => `Pergunta ${i + 1}: ${ans}`).join('\n')}`
      : '';

  return `Você é um consultor de planejamento especializado em metas SMART.

Contexto do projeto:
${params.projectContext || '(sem contexto adicional)'}${previousContext}

Pergunta atual (${params.questionIndex + 1}):
"${params.question}"

Escreva uma resposta SUGERIDA para esta pergunta, como se fosse o próprio usuário respondendo (primeira pessoa), com base no contexto e nas respostas anteriores.
Regras:
- Seja concreto e específico para este projeto, em 1 a 3 frases, em português do Brasil.
- Se faltar informação, proponha uma suposição razoável e realista; o usuário vai revisar e editar.
- Mantenha coerência com as respostas anteriores.

Retorne APENAS o texto da resposta sugerida, sem aspas, sem explicações, sem formatação JSON ou Markdown.`;
}

/**
 * Estimativa honesta do esforço que a meta exige, independente do tempo que o usuário tem.
 * Também extrai o prazo pedido e as horas semanais das respostas, para a conta de viabilidade.
 */
export function buildEffortEstimatePrompt(params: {
  projectContext: string;
  answers: string[];
  today: string;
}): string {
  return `Você é um especialista em estimativa de esforço para metas pessoais e profissionais (idiomas, certificações, esportes, estudos, projetos de software, saúde etc.).

Hoje é ${params.today}.

Contexto do projeto:
${params.projectContext || '(sem contexto adicional)'}

Respostas do usuário às perguntas estratégicas:
${params.answers.map((answer, i) => `${i + 1}. ${answer}`).join('\n')}

Tarefa:
1. Identifique a meta final e o nível de partida do usuário.
2. Estime HONESTAMENTE quantas horas de dedicação efetiva são necessárias para atingir a meta a partir desse nível.
   - Use referências públicas reconhecidas quando existirem (ex.: horas de estudo do FSI e do Quadro Europeu (CEFR) para idiomas, cargas de preparação de certificações, planos de treino, ementas de cursos).
   - NÃO ajuste a estimativa ao prazo ou às horas que o usuário tem: estime o que a meta realmente exige.
   - Dê uma faixa (mínimo, provável, máximo) em horas.
3. Extraia o prazo final pedido pelo usuário (data) e as horas por semana que ele pode dedicar.

Retorne APENAS um objeto JSON, sem texto adicional:
{
  "goal": "meta final em uma frase",
  "startingLevel": "nível de partida em uma frase",
  "effort": {
    "minHours": 900,
    "likelyHours": 1200,
    "maxHours": 1600,
    "basis": "referência e raciocínio em 1-2 frases"
  },
  "requestedDeadline": "AAAA-MM-DD ou null se não houver prazo",
  "weeklyHours": 7
}`;
}

/** Realidade de esforço × capacidade calculada antes de escrever o SMART. */
export interface SmartRealityContext {
  likelyHours: number;
  minHours: number;
  maxHours: number;
  basis: string;
  weeklyHours: number;
  feasible: boolean;
  /** Datas já formatadas (dd/mm/aaaa) */
  requestedDeadline?: string;
  deadline: string;
  capacityHours?: number;
  requiredWeeklyHours?: number;
  coveragePct?: number;
}

function buildRealityBlock(reality: SmartRealityContext): string {
  const effortLine = `- Esforço estimado para a meta: ~${reality.likelyHours}h (faixa ${reality.minHours}h a ${reality.maxHours}h). Base: ${reality.basis || 'estimativa de especialista'}`;
  const weeklyLine = `- Capacidade do usuário: ${reality.weeklyHours}h por semana`;

  if (!reality.requestedDeadline) {
    return `REALIDADE DO ESFORÇO (calculada, use estes números):
${effortLine}
${weeklyLine}
- O usuário não definiu prazo. Prazo realista pelo esforço: ${reality.deadline}

Regras: o campo "temporal" deve usar o prazo ${reality.deadline} e citar marcos intermediários; "achievable" deve citar o esforço estimado e o ritmo semanal.`;
  }

  if (reality.feasible) {
    return `REALIDADE DO ESFORÇO (calculada, use estes números):
${effortLine}
${weeklyLine}
- Prazo pedido: ${reality.requestedDeadline}. Capacidade até lá: ~${reality.capacityHours}h — a meta CABE no prazo.

Regras: mantenha o prazo ${reality.requestedDeadline} em "temporal"; "achievable" deve citar o esforço estimado frente à capacidade.`;
  }

  return `REALIDADE DO ESFORÇO (calculada, use estes números):
${effortLine}
${weeklyLine}
- Prazo pedido: ${reality.requestedDeadline}. Capacidade até lá: ~${reality.capacityHours}h, só ${reality.coveragePct}% do esforço necessário.
- A meta NÃO cabe no prazo pedido. Para cumpri-lo seriam necessárias ~${reality.requiredWeeklyHours}h por semana.
- Prazo realista mantendo ${reality.weeklyHours}h/semana: ${reality.deadline}

Regras obrigatórias:
- "temporal": use o prazo realista ${reality.deadline} como conclusão e transforme a data pedida (${reality.requestedDeadline}) em MARCO INTERMEDIÁRIO, dizendo o que é realista ter alcançado até lá com ~${reality.capacityHours}h.
- "measurable": inclua o indicador do marco intermediário e o da meta final.
- "achievable": explique com os números (esforço × capacidade) por que o prazo foi ajustado; não diga que a meta original era viável.
- "risks": inclua o risco de subestimar o esforço e a alternativa de aumentar as horas semanais (~${reality.requiredWeeklyHours}h) para antecipar.
- Mantenha "weeklyHours" = ${reality.weeklyHours}.`;
}

function smartObjectiveBase(params: {
  projectContext: string;
  answers: string[];
  reality?: SmartRealityContext;
}): string {
  return `Você é um consultor de gestão de projetos especializado em metodologias PMBOK e PRINCE2.

Contexto do projeto:
${params.projectContext}

Respostas do usuário às perguntas estratégicas:
${params.answers.map((answer, i) => `${i + 1}. ${answer}`).join('\n')}

${params.reality ? `${buildRealityBlock(params.reality)}\n\n` : ''}Agora, crie um objetivo SMART (Specific, Measurable, Achievable, Relevant, Temporal) para este projeto, realista em esforço e prazo.
IMPORTANTE: inclua explicitamente a capacidade semanal de execução em horas (weeklyHours), baseada nas respostas do usuário.

Retorne APENAS um objeto JSON no seguinte formato, sem texto adicional:
{
  "specific": "Descrição clara e específica do que será feito",
  "measurable": "Métricas quantificáveis (ex: 500 produtos, 100k visitantes/mês)",
  "achievable": "Análise de viabilidade com recursos disponíveis",
  "relevant": "Por que este projeto é importante para o negócio",
  "temporal": "Prazo específico com data de conclusão",
  "weeklyHours": 12,
  "summary": "Resumo executivo em 1-2 frases",
  "risks": ["risco 1", "risco 2", "risco 3"]
}`;
}

export function buildSmartObjectivePrompt(
  params: Parameters<typeof smartObjectiveBase>[0] & { feedback?: string[] },
): string {
  return smartObjectiveBase(params) + agentFeedbackBlock(params.feedback);
}
