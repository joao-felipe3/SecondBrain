# Extensão do Guardião

Conta ao [cliente desktop](../Desktop/README.md) qual domínio está na aba ativa (Fase 13, item 4). Funciona no Chrome e no
Edge, em JavaScript puro, sem build.

## Instalar

1. Abra `chrome://extensions` ou `edge://extensions` e ligue o **Modo do desenvolvedor**.
2. Clique em **Carregar sem compactação** e escolha esta pasta.
3. Deixe o Guardião aberto. Sem nenhum selo no ícone, está tudo certo: `!` é sem conexão, `II` é pausado ou desligado.

## Como funciona

- Quando a aba ou a janela muda, e a cada 30 s, ela manda `{ browser, host, focused }` para `http://127.0.0.1:47615/tab`.
- Só o domínio sai do navegador. Com a proteção opcional do YouTube autorizada, o handle/ID e o tipo de página também vão
  somente para o Guardião local; URL, caminho, busca e título nunca são enviados ao Backend.
- O cliente guarda o domínio só na memória. O tempo conta quando esse navegador está na frente e o domínio está na lista.
- O cliente recusa qualquer origem que não seja esta extensão. O id vem do `key` do `manifest.json`; trocar a chave exige
  trocar `EXTENSION_ORIGIN` em `Desktop/src-tauri/src/bridge.rs`.
- Durante uma sessão do cronômetro ou numa escalada suave, a resposta pode trazer um bloqueio suave: a aba vai para
  `blocked.html`, e o endereço original fica guardado só no `#` dela. Sem o Guardião aberto, "deixar passar" continua
  funcionando.
- Num contrato de foco ou no nível de bloqueio duro da escalada no dia, a página cobre o site **sem** "deixar passar" nem
  "5 minutos e volto", mantém o botão de emergência (que libera na hora) e consulta `/look` a cada 10 s para reabrir a aba
  assim que o contrato terminar ou a emergência for acionada no app.
- Na trava das fontes, a página não tem "deixar passar": oferece os passes, o passe grátis, a Taverna e a emergência. Ela
  pergunta a cada 10 s em `/look` se um passe do app já abriu o site, e começa um passe em `/pass`.
- A proteção por canal do YouTube é opcional: o botão da extensão pede acesso somente a `youtube.com`. Handles e IDs
  configurados sincronizam pelo Backend; o canal da aba vai apenas ao Guardião local, nunca ao Backend.
- A trava das fontes e os bloqueios duros (contrato de foco e escalada dura) cobrem também a página à vista numa janela que
  não está em uso, em até 30 s, menos se ela estiver minimizada. Nessa janela, sessão de foco e pausa só cobrem quando a
  pessoa clica nela.
- Com um passe correndo, o ícone conta os minutos. No fim, a aba à vista volta a ser coberta, com o endereço guardado.
- Depois de "voltar para a tarefa", a resposta traz o endereço do SecondBrain, e ela vai para essa aba.
- Se a extensão ficar 100 s sem dar sinal, a janela do Guardião avisa.

Testes: `npm test` nesta pasta.

## Limites de hoje

- **Firefox:** falta. Lá o id muda a cada instalação, então a conferência de origem precisa de outro caminho.
- **Janela anônima:** só com a permissão ligada na página da extensão.
