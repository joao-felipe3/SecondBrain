# ADR-035: Memória do que já foi feito

- **Status**: ✅ Aceito (24/12/2026); implementado, falta uso real
- **Domínio**: Backend e Frontend

## Contexto

A conversa do projeto só conhece aquele projeto. A Fase 16 (itens 8 a 13) pede que ela lembre do que a pessoa já fez, com busca por
sentido e por palavras, no MongoDB Atlas Vector Search. Os textos são pessoais, e o Gemini precisa lê-los para a busca por sentido.

## Decisão

- **O que entra**: tarefas concluídas e a Descarga. Diário, humor, respostas pessoais, hábitos e manutenção ficam de fora. A anotação
  que virou tarefa também sai, porque a tarefa já a representa, e a que virou nota, porque as notas não vão para a IA
  ([ADR-039](039-notes.md)).
- **Desligada até a pessoa ligar**: antes de ligar, a tela diz que os textos vão para o Gemini, que no plano gratuito o Google pode
  usá-los para melhorar os produtos dele, e quanto custa. "Apagar a memória" remove tudo o que foi guardado.
- **Pela fila** ([ADR-033](033-background-jobs-and-app-changes.md)): o texto é guardado na hora e já é achado pelas palavras. O vetor
  da busca por sentido vem até um minuto depois. Se o Gemini falhar, a conversa continua com a busca por palavras.
- **Sem o índice do Atlas**: a busca lê as lembranças da pessoa e calcula no próprio Backend. São centenas de textos, com 3 KB de
  vetor cada um. Assim não há serviço para configurar, e o mesmo código roda nos testes.
- **Poucos trechos**: as duas buscas são unidas pela posição em cada uma. O mesmo projeto pesa um pouco mais, e o antigo, um pouco
  menos. Só as 4 melhores vão para a IA, com até 600 letras cada.
- **Com a fonte**: a IA diz quais lembranças usou, por número, e a tela mostra o nome e a data que o servidor tem.
- **Fora da pesquisa na web**: numa pergunta com web, nem as lembranças nem as respostas que saíram delas vão junto.
- **Modelo**: `gemini-embedding-2`, com 768 números, a US$ 0,20 por milhão de tokens. Cada vetor guarda a versão do modelo; ao trocar,
  o app refaz todos e não mistura os antigos com os novos.

## Onde no código

- `Backend/src/memory/`: `memory.rules.ts` (o que entra e como ordena), `memory.service.ts`, `memory.listener.ts`.
- `GET`, `PUT` e `DELETE /memory`. Coleções `memory_items` e `memory_state`.
- `Frontend/features/settings/components/MemorySettings.vue` e a página "Conversa" do projeto.

## Consequências

- Apagar um projeto inteiro não avisa tarefa por tarefa. Por isso, cada lembrança é conferida antes de ser usada, e a memória inteira
  é conferida quando o Backend sobe.
- As respostas antigas da conversa continuam no histórico depois de apagar a memória.
- Cada pergunta lê todos os vetores. Se passar de uns 5 mil textos, vale trocar pelo índice do Atlas; os dados já estão no banco.
- A qualidade da busca com textos reais ainda não foi medida.
- As notas livres existem desde a Fase 17B, mas só entram na Fatia 5 dela ([ADR-039](039-notes.md)). As ligações entre projetos e tarefas (item 25)
  ficaram no [ADR-037](037-linked-context.md).
