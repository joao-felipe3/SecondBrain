# Grafo do código (Graphify)

Use o grafo para perguntas de **estrutura** e a busca de texto para o resto. O objetivo é gastar
menos contexto.

| Pergunta                                       | Comando                           | Custo medido (tokens) |
| ---------------------------------------------- | --------------------------------- | --------------------- |
| Quem depende de X? O que quebra se eu mudar X? | `graphify affected "X" --depth 1` | 150 a 550             |
| O que é X e a que ele se liga?                 | `graphify explain "X"`            | 200 a 500             |
| Como A se liga a B?                            | `graphify path "A" "B"`           | menos de 100          |
| Onde aparece este texto ou nome?               | busca de texto (Grep)             | 100 a 250             |

- `X` é o nome exato de uma classe, função ou arquivo (ex.: `PaceService`, `remainingWork`).
- A resposta traz arquivo e linha: leia só esses trechos, não o arquivo inteiro.
- Para achar um texto ou nome, a busca de texto sai mais barata que o grafo.
- Evite `graphify query` com pergunta em linguagem natural: no teste custou ~1.600 tokens e não achou
  a função certa. Se usar, passe nomes de símbolos e `--budget 600`.
- Não leia `graphify-out/graph.json`, `graph.html` nem `GRAPH_REPORT.md` (o relatório sozinho passa
  de 17 mil tokens).
- O grafo é atualizado em segundo plano depois de cada commit e leva de 1 a 3 minutos (andamento em
  `graphify-out/update.log`). Para código alterado e ainda não commitado, use a busca de texto.
- Se `graphify` não estiver no PATH, use `python -m graphify`. Sem `graphify-out/graph.json` (clone
  novo), rode `graphify update .` uma vez.
