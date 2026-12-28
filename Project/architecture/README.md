# Diagramas da arquitetura

Desenhos do SecondBrain por assunto, conferidos com o código em 25/12/2026. O texto que explica os módulos, os eventos e as regras do
código está em [ARCHITECTURE.md](../ARCHITECTURE.md). O porquê de cada escolha está nas [ADRs](../adr/README.md).

## Visão geral (C4)

| Diagrama                                         | O que mostra                                                                 |
| :----------------------------------------------- | :--------------------------------------------------------------------------- |
| [c4-system-context.puml](c4-system-context.puml) | Nível 1: quem usa o sistema e com quais serviços ele fala                    |
| [c4-container.puml](c4-container.puml)           | Nível 2: Frontend, Backend, Guardião, extensão, banco e serviços de fora     |
| [c4-deployment.puml](c4-deployment.puml)         | Onde tudo roda: na nuvem, um processo só atrás do Caddy; no computador, dois |

## Por dentro de cada parte

| Diagrama                                                         | O que mostra                                                                  |
| :--------------------------------------------------------------- | :---------------------------------------------------------------------------- |
| [c4-component-wbs-planning.puml](c4-component-wbs-planning.puml) | Do objetivo às tarefas: o agente, o passo a passo pela pessoa e as ondas      |
| [c4-component-adr-retrieval.puml](c4-component-adr-retrieval.puml) | Consulta lexical das ADRs e síntese opcional com IA                          |
| [c4-component-diegetic-ui.puml](c4-component-diegetic-ui.puml)   | O Saguão em camadas, no computador e no celular                               |

## Passo a passo (sequência)

| Diagrama                                                         | O que mostra                                                              |
| :--------------------------------------------------------------- | :------------------------------------------------------------------------ |
| [SequenceDiagramTask.puml](SequenceDiagramTask.puml)             | Criar, editar, concluir (com "Desfazer" e checklist) e excluir uma tarefa |
| [SequenceDiagramProjectWBS.puml](SequenceDiagramProjectWBS.puml) | O agente monta o plano, a pessoa aprova e as ondas viram tarefas          |
| [SequenceDiagramDiegeticUI.puml](SequenceDiagramDiegeticUI.puml) | Sair do Saguão por uma porta: o que carrega antes, o zoom e o som         |

## Modelo de dados

[ClassDiagram.puml](ClassDiagram.puml) tem todas as coleções do banco, em cinco desenhos no mesmo arquivo:

1. `ModeloPlanejamento`: tarefas, projetos, ondas, riscos e requisitos
2. `ModeloRotina`: rotina, foco, organização pessoal e configurações
3. `ModeloJogo`: herói, recompensas, combate, crônicas e aventura
4. `ModeloPercepcaoReflexao`: Guardião, progresso, diário, espelho e memória
5. `ModeloBase`: acesso, trabalho em segundo plano e gasto com IA

Cada coleção mostra só os campos principais; a lista completa está nos arquivos `*.schema.ts`. O `?` marca campo opcional. Linha cheia é
vínculo por id; pontilhada, referência que pode faltar ou que está dentro de uma lista. O formato dos pedidos e das respostas da API não
entra aqui: no uso local, sem exigir sessão, o Backend mostra o Swagger em `http://localhost:3000/api`.

## Como ver e editar

- **No VS Code:** instale a extensão PlantUML (`jebbs.plantuml`), abra o arquivo e aperte `Alt + D`. No modelo de dados, aparece o
  desenho em que o cursor está.
- **Exportar:** `F1` e depois `PlantUML: Export Current Diagram`.
- **Ao mudar o código:** corrija o desenho do assunto no mesmo commit. O GitHub não desenha arquivos `.puml` nem confere se estão certos.
