import { agentFeedbackBlock } from './agent-feedback';
/**
 * Pure prompt builder functions for WBS domain.
 * No NestJS decorators, no side effects — only string construction.
 */

/** Faixa de entregas (nível 1) proporcional à quantidade de pacotes. */
function deliverableRange(packageCount: number): { min: number; max: number } {
  if (packageCount <= 8) return { min: 2, max: 4 };
  if (packageCount <= 20) return { min: 3, max: 6 };
  return { min: 4, max: 8 };
}

function wbsGenerationBase(smartObjective: {
  specific: string;
  measurable: string;
  achievable: string;
  relevant: string;
  temporal: string;
  weeklyHours?: number;
  budgetHours?: number;
  weeksAvailable?: number;
  packageCount?: number;
  summary?: string;
  materialsContext?: string;
  researchContext?: string;
}): string {
  const budget = Number(smartObjective.budgetHours);
  const hasBudgetContext = Number.isFinite(budget) && budget > 0;
  const weeklyHours = Number(smartObjective.weeklyHours);
  const weeksAvailable = Number(smartObjective.weeksAvailable);
  const packageCount = Number(smartObjective.packageCount);
  const hasSizing = hasBudgetContext && Number.isFinite(packageCount) && packageCount > 0;

  return `Você é um consultor de gestão de projetos especializado em WBS (Work Breakdown Structure) segundo PMBOK.

Baseado no objetivo SMART abaixo, gere uma WBS hierárquica para o projeto, dimensionada pelo esforço real da meta.

Objetivo SMART:
- Específico: ${smartObjective.specific}
- Mensurável: ${smartObjective.measurable}
- Atingível: ${smartObjective.achievable}
- Relevante: ${smartObjective.relevant}
- Temporal: ${smartObjective.temporal}
${Number.isFinite(weeklyHours) && weeklyHours > 0 ? `- Capacidade semanal: ${weeklyHours}h/semana` : ''}
${hasBudgetContext ? `- Esforço total necessário para a meta (orçamento da WBS): ${budget.toFixed(0)}h` : ''}
${Number.isFinite(weeksAvailable) && weeksAvailable > 0 ? `- Janela temporal: ${Math.round(weeksAvailable)} semanas` : ''}
${smartObjective.summary ? `- Resumo: ${smartObjective.summary}` : ''}
${
  smartObjective.materialsContext
    ? `
${smartObjective.materialsContext}
Use os materiais para escolher os temas e a ordem dos pacotes (priorize os tópicos que as provas mais cobram); não invente conteúdo que eles não sustentam. Quando um pacote vier dos materiais, acrescente nele "sources": ["nome do arquivo, p.N"] com a origem.
`
    : ''
}
${
  smartObjective.researchContext
    ? `
${smartObjective.researchContext}
Use a pesquisa para decidir a ordem dos assuntos, o tipo de prática e o peso de cada entrega; não copie nada dela que contradiga o objetivo, o prazo ou o orçamento.
`
    : ''
}
REGRAS IMPORTANTES:
1. A WBS deve ter MÁXIMO 3 níveis de profundidade; evite nível 3 sempre que possível
${
  hasSizing
    ? `2. Gere ${deliverableRange(packageCount).min} a ${deliverableRange(packageCount).max} entregas principais (nível 1), em ordem de progressão (fundamentos antes, avançado e consolidação depois)
3. No total, gere cerca de ${packageCount} pacotes de trabalho (nós folha) — entre ${Math.max(1, Math.floor(packageCount * 0.85))} e ${Math.ceil(packageCount * 1.15)} — distribuídos entre as entregas conforme o peso de cada uma
4. Cada pacote cobre uma etapa concreta e distinta da meta; NÃO repita pacotes nem crie pacotes genéricos ("Estudo geral", "Revisão") para preencher horas`
    : `2. Inclua 3-4 entregas principais (nível 1)
3. Cada entrega deve ter 2-4 pacotes de trabalho (nível 2)
4. Cada pacote cobre uma etapa concreta e distinta da meta`
}
5. Cada pacote de trabalho (nó folha) deve ter entre 8 e 80 horas estimadas (regra 8/80)${hasSizing ? ', idealmente entre 20 e 60h' : ''}
6. Nós intermediários: estimatedHours = soma dos filhos
7. Use nomes claros e descritivos mas CURTOS
8. Descrições BREVES (máximo 1 linha)
${hasBudgetContext ? `9. A soma dos nós folha deve ficar próxima de ${budget.toFixed(0)}h (entre ${Math.round(budget * 0.9)}h e ${Math.round(budget * 1.1)}h): é o esforço que a meta exige, não reduza o escopo para caber em menos horas` : ''}

Retorne APENAS um array JSON válido e completo, sem texto adicional:
[
  {
    "name": "Nome da Entrega Principal",
    "description": "Descrição breve",
    "level": 1,
    "estimatedHours": 120,
    "order": 1,
    "children": [
      {
        "name": "Pacote de Trabalho",
        "description": "Descrição",
        "level": 2,
        "estimatedHours": 40,
        "order": 1,
        "children": [
          {
            "name": "Sub-pacote",
            "description": "Descrição",
            "level": 3,
            "estimatedHours": 20,
            "order": 1,
            "children": []
          }
        ]
      }
    ]
  }
]`;
}

export function buildWbsDecompositionPrompt(node: {
  name: string;
  description?: string;
  estimatedHours: number;
}): string {
  return `Você é um consultor de gestão de projetos especializado em WBS (Work Breakdown Structure).

O seguinte pacote de trabalho viola a regra 8/80 (deve ter entre 8 e 80 horas):

Nome: "${node.name}"
Descrição: "${node.description || 'Sem descrição'}"
Horas Estimadas: ${node.estimatedHours}h

${
  node.estimatedHours > 80
    ? `Este pacote é MUITO GRANDE (${node.estimatedHours}h > 80h). Sugira como decompor em sub-pacotes menores, cada um entre 8-80 horas.`
    : `Este pacote é MUITO PEQUENO (${node.estimatedHours}h < 8h). Sugira como combinar com outras atividades ou expandir o escopo para atingir pelo menos 8 horas.`
}

Retorne APENAS um array JSON com os sub-pacotes sugeridos:
[{
  "name": "Nome do sub-pacote",
  "description": "Descrição",
  "estimatedHours": 20,
  "level": 3,
  "order": 1,
  "children": []
}]`;
}

export function buildWbsGenerationPrompt(
  smartObjective: Parameters<typeof wbsGenerationBase>[0] & { feedback?: string[] },
): string {
  return wbsGenerationBase(smartObjective) + agentFeedbackBlock(smartObjective.feedback);
}
