/**
 * Pure prompt builder functions for the Risk Assessment domain.
 * No NestJS decorators, no side effects — only string construction.
 */

/**
 * Riscos de um projeto pessoal, executado por uma pessoa só. Recebe o bloco de contexto montado a
 * partir do projeto real (ver risk-context.util.ts).
 */
export function buildRiskAssessmentPrompt(projectContext: string): string {
  return `Você ajuda uma pessoa a levar adiante um projeto PESSOAL, executado só por ela, em poucas horas por semana.
Identifique de 4 a 7 riscos reais de execução deste projeto.

${projectContext}

Pense em riscos como:
- adesão e abandono (motivação cai, rotina quebra, semanas sem avançar);
- capacidade (horas reais menores que as planejadas, prazo que não fecha no ritmo);
- platô ou estagnação (estudar muito e não sentir progresso);
- desequilíbrio entre partes da meta (ex.: só teoria e nenhuma prática, uma frente parada por meses);
- dependência de material, ferramenta, curso ou pessoa;
- saúde, energia e mudanças de rotina.

Não use riscos de empresa ou de equipe (orçamento, fornecedores, contratação, dados da empresa,
infraestrutura de software) a menos que o próprio projeto seja sobre isso.

Para cada risco, retorne:
- description (string): o risco em uma frase, específico para este projeto;
- trigger (string): um sinal observável de que ele está acontecendo (ex.: "2 semanas seguidas abaixo de metade das horas planejadas");
- mitigationPlan (string): UMA ação pequena e concreta que a pessoa pode fazer nesta semana (começa com verbo);
- probability (number): 0 a 100;
- impact (number): 1 a 5;
- signal (objeto): como o app deve acompanhar o sinal de alerta. Escolha o metric mais adequado:
    "weekly_hours" (threshold = horas mínimas por semana; weeks = semanas seguidas abaixo),
    "weeks_without_session" (weeks = semanas sem nenhum registro de estudo),
    "wave_delay_days" (threshold = dias de atraso tolerados na onda atual),
    "manual" (o app não consegue medir; weeks = de quantas em quantas semanas perguntar);
- suggestedResponse (string): a melhor resposta para este risco:
    "watch" (ainda não aconteceu: agir só se o sinal aparecer),
    "habit" (prevenção contínua, vira rotina recorrente),
    "plan" (a causa está no planejamento: redistribuir pacotes ou rever horas e prazo),
    "once" (uma ação pontual resolve),
    "accept" (não vale agir).
  A ação (mitigationPlan) é o que a pessoa fará se escolher agir ou quando o sinal aparecer.

Responda APENAS com JSON, sem markdown:
{
  "risks": [
    {
      "description": "Abandonar o estudo depois das primeiras semanas por falta de progresso visível",
      "trigger": "Duas semanas seguidas sem nenhuma sessão registrada",
      "mitigationPlan": "Marcar 3 sessões curtas fixas na agenda desta semana",
      "probability": 50,
      "impact": 5,
      "signal": { "metric": "weeks_without_session", "threshold": 0, "weeks": 2 },
      "suggestedResponse": "watch"
    }
  ]
}`;
}
