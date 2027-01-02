# ADR-039: As notas têm lugar próprio, texto puro e ficam fora da IA

- **Status**: ✅ Aceito (25/12/2026)
- **Domínio**: Backend e Frontend

## Contexto

A única nota que existia nascia na Caixa de Descarga e virava um registro das Crônicas, com o tipo da conversa do Mestre
(`mentor-note`). Não dava para editar, buscar nem apagar. A Fase 17B pede notas de verdade (itens 6, 15, 18 e 19).

A pessoa usava o ColorNote, mas as notas de lá já não são usadas, e hoje ela anota só de vez em quando. Por isso não há importação
(o item 14 saiu dos requisitos), e nada no app cobra o uso das notas.

## Decisão

### Onde ficam

Coleção própria, `notes`. Na tela, uma janela na Biblioteca, ao lado dos projetos, sem sala nova. Ela também abre de qualquer sala: no
computador pela Descarga ou pela tecla N, e no celular pelo Mais.

### Achar (item 17)

- **Fixadas** no alto; as outras continuam na ordem da última mudança, que faz o papel de "recentes".
- **Etiquetas** são uma lista curta na própria nota (até 10, de 30 letras), sem cadastro. "Casa" e "casa" são a mesma. A lista filtra por elas.
- **Busca do app**: acha a nota pelo nome, texto e etiqueta, no aparelho. A particular também aparece, porque a busca é da própria pessoa e nada
  sai dele; o que o item 19 tira é a IA e a busca por significado.
- Um app ainda não atualizado grava sem `tags` e `pinned`: o servidor mantém o que já tinha.

### Para onde a nota aponta (itens 16 e 18)

A nota guarda `links`, uma lista de `{ kind, id }` com projeto, tarefa, outra nota, trilha ou módulo de estudo (até 20; os dois últimos na [ADR-050](050-academy-study-tracks-and-tutors.md)). A área continua em `areaId`, porque é uma só.

- **Só a nota guarda a ligação.** As notas de uma tarefa ou de um projeto saem da lista que o aparelho já tem. Assim funciona sem internet e
  não há dois lados para desencontrar.
- **Apagar o outro lado não muda a nota.** A ligação aparece como "Tarefa apagada", e a pessoa tira se quiser.
- `projectId` é o primeiro projeto da lista, para a memória da conversa ([ADR-035](035-memory-of-what-was-done.md)). As notas de antes só têm
  ele, e a leitura o mostra como ligação: não houve migração.
- Um app antigo não manda `links`, e o que está guardado continua.
- **Hábito fica de fora:** cada dia é uma tarefa nova, e a ligação ficaria presa em um deles.
- **O trecho que vira tarefa** é criado pela rota comum de tarefas, sem prazo. Ela não passa pela fila do aparelho, então pede conexão.
  Vindo de uma nota particular, o aviso diz que a tarefa não é particular: ela segue as regras das tarefas.

### O texto é puro

O texto é guardado como a pessoa escreveu, com as marcas comuns do Markdown (ampliado em 31/12/2026): títulos (`#` a `######`), listas com
ponto, número e de marcar (com recuo), `> citação`, bloco de código, linha divisória, `**negrito**`, `*itálico*`, `~~riscado~~`, código e
`[link](endereço)` e tabelas (no celular, cada linha vira um bloco). Imagens ficam de fora.
A tela separa as linhas (`readNote`) e monta os elementos do Vue. Não existe HTML guardado nem `v-html`, então não há o que limpar:
`<script>` numa nota aparece escrito. Só endereços `http` e `https` viram link.

### Uma gravação só

`PUT /notes/:id` leva a nota inteira e serve para criar, mudar, apagar (`deleted: true`) e restaurar.

- **O id nasce no aparelho.** A nota feita sem internet já tem o id definitivo, e reenviar o mesmo pedido não muda nada.
- **Tudo passa pela fila** de `outbox.ts`, com ou sem internet. A gravação nova da mesma nota toma o lugar da que ainda não saiu.
- **Dois aparelhos.** Cada gravação diz a versão que conhecia (`base`) e a aba que escreveu (`editor`). Se a última gravação foi de
  outra aba e esta não a tinha visto, o texto de lá vira uma nota ao lado, "(outra versão)". A tela avisa.
- **Na dúvida, nada se perde.** Apagar uma versão antiga não apaga o que foi escrito depois. Escrever numa nota apagada em outro lugar a
  traz de volta. "Particular" marcado em um aparelho continua valendo.

### O que vai para a IA

Nada sai sozinho. O Claude lê as que não são particulares se a pessoa ligar isso na chave dele ([ADR-040](040-outside-keys.md)). Desde 28/12/2026 (Fatia 5, item 19), a memória da conversa do projeto também indexa as notas que não são particulares quando a pessoa liga a memória em Configurações ([ADR-035](035-memory-of-what-was-done.md)). Marcar uma nota como "Particular" ou apagá-la a remove na hora da coleção `memory_items` (mesmo com a memória desligada), e tanto o preparo dos embeddings quanto a busca conferem de novo `isPrivate: false` e `deletedAt: null` antes de enviar qualquer texto à IA.

O pensamento da Descarga que vira nota sai como Descarga da memória ([ADR-035](035-memory-of-what-was-done.md)) e passa a responder como nota. Se ela virar particular, sai da memória na hora sem sobrar rastro da Descarga original.

### Lixeira, backup e exportação

A nota apagada fica 30 dias com `deletedAt`, e um índice do Mongo a remove depois. Está no "Exportar tudo" (`notas`) e no backup, que
copia o banco inteiro.

### As notas antigas

Ao subir, o Backend copia para `notes` as que nasceram na Descarga, com texto, data e projeto, e só então as tira das Crônicas. Parar no
meio não perde nada, e repetir não duplica. O filtro "Notas" das Crônicas saiu, porque só restariam nele as conversas do Mestre, que
continuam em "Tudo".

## Onde no código

- `Backend/src/notes/`: `notes.service.ts` (gravação e versões), `chronicle-notes.service.ts` (mudança das antigas).
- `Frontend/composables/useNotes.ts` e `utils/notes.ts` (o texto, sem Vue).
- `Frontend/features/notes/components/`: `NotesPanel.vue`, `NoteEditor.vue`, `NoteText.vue`, `NoteLinks.vue` (as
  ligações da nota) e `LinkedNotes.vue` (as notas de uma tarefa ou projeto).
- `Frontend/composables/offline/outbox.ts`: `onDelivered`, para quem precisa da resposta do servidor.

## Consequências

- A lista traz o texto de todas as notas, e a busca é feita no aparelho. Para centenas de notas é rápido e funciona sem internet. Com
  milhares, a lista precisaria trazer só o começo de cada uma.
- As notas ficam guardadas no aparelho, como as tarefas. Quem abre o app nesse aparelho vê também as particulares.
- Quem escreve ao mesmo tempo em dois aparelhos ganha cópias, em vez de um texto juntado sozinho.
- Desde 28/12/2026 (Fatia 5, item 19), a conversa do projeto lembra das notas não particulares (incluindo as convertidas da Descarga) quando a memória está ligada, mantendo as particulares fora de qualquer envio à IA.

## Alternativas

- **Continuar nas Crônicas.** Misturaria o diário do que aconteceu com o que a pessoa quer guardar e editar.
- **Editor visual com HTML.** Precisa de duas bibliotecas (o editor e a limpeza) e guarda um formato que só ele entende.
- **Juntar as duas versões automaticamente.** Bem mais código para um caso raro, e o resultado pode sair errado sem ninguém ver.

## Validação

- `Backend/tests/integration/notes.integration.spec.ts`, `Frontend/tests/unit/notes.spec.ts` e `notes-links.spec.ts`.
- Telas em 1920×810, 1440×900, 1280×1000 e 360×740, com a conexão cortada no meio da escrita.
