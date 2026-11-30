/**
 * Pure prompt builder functions for the RTM (Requirements Traceability Matrix) domain.
 * Extracted from `src/tasks/services/traceability/utils/rtm-ai.utils.ts`.
 * No NestJS decorators, no side effects — only string construction.
 */

export function buildGenerateRequirementsPrompt(
  smartObjective: Record<string, string | undefined>,
): string {
  return `Você é um planejador de desenvolvimento pessoal.
 
Objetivo:
Gerar uma estrutura rastreável no formato objetivo -> hábito -> etapa -> ação.
 
Regras:
- Foque em projetos pessoais (aprendizado, rotina, hábitos, produtividade).
- Gere uma árvore prática e rastreável.
- Retorne entre 10 e 24 itens no total.
- Cada item deve ter:
\t- ref: identificador curto único (ex: O1, H1, E1, A1)
\t- parentRef: referência do pai (null apenas para objective)
\t- kind: objective | habit | stage | action
\t- description: descrição clara, específica e mensurável
- Ações devem ser executáveis (o que fazer de fato).
- Sem markdown.
 
Smart Objective:
- O: ${smartObjective.objective || ''}
- Específico: ${smartObjective.specific || ''}
- Mensurável: ${smartObjective.measurable || ''}
- Alcançável: ${smartObjective.achievable || ''}
- Relevante: ${smartObjective.relevant || ''}
- Temporal: ${smartObjective.temporal || ''}
 
Retorne SOMENTE um JSON array:
[
\t{ "ref": "O1", "parentRef": null, "kind": "objective", "description": "..." },
\t{ "ref": "H1", "parentRef": "O1", "kind": "habit", "description": "..." },
\t{ "ref": "E1", "parentRef": "H1", "kind": "stage", "description": "..." },
\t{ "ref": "A1", "parentRef": "E1", "kind": "action", "description": "..." }
]`;
}

export function buildAutoMapBatchPrompt(tasksDesc: string, actionsDesc: string): string {
  return `Você é um analista de rastreabilidade para desenvolvimento pessoal.
 
Vincule cada tarefa à ação da jornada mais aderente.
- Prefira vincular a ações existentes.
- Use "ORPHAN" somente quando nenhuma ação fizer sentido.
 
ACOES DISPONIVEIS:
${actionsDesc}
 
TAREFAS:
${tasksDesc}
 
Retorne JSON array:
[
\t{ "taskId": "...", "requirementId": "...", "confidence": 0.7 }
]
 
Sem markdown.`;
}

export function buildGenerateTasksPrompt(actionDescription: string): string {
  return `Você é um especialista em planejamento pessoal.
 
Ação da jornada:
"${actionDescription}"
 
Gere 1-2 tarefas práticas e executáveis para cumprir essa ação.
Retorne JSON array:
[
\t{ "title": "...", "description": "..." }
]
Sem markdown.`;
}

/**
 * Vincula itens da jornada aos pacotes da WBS que os contemplam (rastreabilidade de escopo).
 * itemsDesc: "id | nível | descrição"; packagesDesc: "id | caminho | horas".
 */
export function buildScopeLinkPrompt(itemsDesc: string, packagesDesc: string): string {
  return `Você é um analista de rastreabilidade de projetos pessoais.

Para cada item da jornada, indique quais pacotes de trabalho da WBS executam esse item.
Regras:
- Use somente ids de pacotes da lista abaixo.
- Um item pode ter de 0 a 3 pacotes; dê [] quando nenhum pacote cobrir o item de fato.
- Itens amplos (objetivo, hábito) podem ficar com [] se forem cobertos pelos seus itens filhos.
- Não force vínculos: um item sem pacote é uma lacuna de escopo que o usuário precisa ver.

PACOTES DA WBS (id | caminho | horas):
${packagesDesc}

ITENS DA JORNADA (id | nível | descrição):
${itemsDesc}

Retorne SOMENTE um JSON array, sem markdown:
[
  { "itemId": "...", "packageIds": ["..."] }
]`;
}

/**
 * Para pacotes da WBS que não servem a nenhum item da jornada: sugere o item que cada um executa.
 * packagesDesc: "id | caminho | horas"; itemsDesc: "id | nível | descrição".
 */
export function buildOrphanLinkPrompt(packagesDesc: string, itemsDesc: string): string {
  return `Você é um analista de rastreabilidade de projetos pessoais.

Os pacotes de trabalho abaixo não estão ligados a nenhum item da jornada. Para cada pacote, escolha o
item da jornada que esse pacote executa.
Regras:
- Use somente ids das duas listas.
- Um item por pacote. Prefira o item mais específico (ação ou etapa) em vez do objetivo.
- Se o pacote não servir a nenhum item de verdade, use null (o usuário vai decidir se o mantém).

PACOTES SEM VÍNCULO (id | caminho | horas):
${packagesDesc}

ITENS DA JORNADA (id | nível | descrição):
${itemsDesc}

Retorne SOMENTE um JSON array, sem markdown:
[
  { "packageId": "...", "itemId": "..." }
]`;
}

/**
 * Propõe pacotes novos para itens da jornada que nenhum pacote da WBS contempla.
 * deliverablesDesc: "id | entrega"; existingDesc: nomes dos pacotes atuais (para não duplicar).
 */
export function buildScopeCreatePrompt(
  itemsDesc: string,
  deliverablesDesc: string,
  existingDesc: string,
): string {
  return `Você é um consultor de planejamento (PMBOK, WBS) para projetos pessoais.

Os itens da jornada abaixo não são executados por nenhum pacote da WBS atual. Proponha pacotes de
trabalho novos para cobri-los.
Regras:
- Cada pacote fica sob uma das entregas existentes (use o id da entrega).
- Agrupe itens parecidos no mesmo pacote; não repita pacotes que já existem.
- estimatedHours entre 8 e 80 (regra 8/80), realista para o trabalho descrito.
- Nome curto e concreto; descrição de 1 linha.

ENTREGAS (id | entrega):
${deliverablesDesc}

PACOTES QUE JÁ EXISTEM (não repetir):
${existingDesc}

ITENS SEM ESCOPO (id | nível | descrição):
${itemsDesc}

Retorne SOMENTE um JSON array, sem markdown:
[
  { "deliverableId": "...", "name": "...", "description": "...", "estimatedHours": 20, "itemIds": ["..."] }
]`;
}
