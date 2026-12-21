# ADR-020: Direção de arte em pixel art da Fase 10 (PixelLab, paleta única e gasto controlado)

**Status:** ✅ Aceito (12/12/2026, revisado em 18/12/2026 depois da prova do PixelLab)

## Contexto

O combate e a Aventura da Fase 10 nasceram com personagens em 3D renderizado sobre o Saguão pintado, e o resultado ficou
feio: silhuetas fracas, escala incoerente entre herói e monstros, cenário sem relação com o resto. Em 12/12 foram
comparados seis caminhos: pixel art feita a partir do 3D, pacotes licenciados, misto, artista encomendado, 3D com
acabamento de pintura e quadros gerados por IA. Em 17 e 18/12 uma prova gastou as 40 gerações grátis do PixelLab
(cenário da floresta, objetos, o líder Grolm animado e um palco de teste) e foi aprovada nos passos de cenário e monstros.

## Decisão

1. **O combate e a Aventura são em pixel art.** Misturar o estilo pintado do Saguão com a arena em pixel art é aceito,
   desde que a moldura (bordas, textos, botões) continue no estilo da Guilda. A câmera é de cima em três quartos, uns
   30°, com o herói de uns 62 px de corpo e cabeça desenhada de cerca de 26 px (estilo chibi). Medidas, câmera e
   mistura de estilos eram sugestões dos documentos de origem, adotadas na prova; não houve votação formal.
2. **O PixelLab é a fonte de cenário, monstros, personagens da história, selos e mapa.** O herói também passou a sair dele
   no plano de 18/12, a partir de uma base aprovada e de variações por `create_character_state`, em vez do caminho
   3D → pixel. Pacotes licenciados só entram se forem CC0 (por exemplo, os da 0x72 na sala da prova).
3. **Uma paleta só, a ENDESGA 32, aplicada por script.** Os pedidos ao PixelLab não levam a paleta; os scripts em
   `scripts/action-sprites/` a aplicam, assim trocar de paleta depois não gasta gerações. A paleta não tem licença
   declarada (origem: Lospec); confirmar com o autor antes de publicar o app.
4. **Cada peça segue o mesmo caminho:** gerar parada, aprovar, só então animar (`idle` e `attack` primeiro, depois o
   resto); um tamanho só, ampliado ×2, ×3 ou ×4, nunca uma folha por tela. Personagem no modo `v3`, uma direção, 8 a 12
   quadros; o texto do pedido diz a proporção logo no começo e em que mão fica a arma. Retoques de contorno, cor e quadros
   ruins são feitos por script, não regerando.
5. **O gasto é controlado.** Conferir o saldo antes de cada lote; parar e avisar se uma frente passar de 1,5 vez o
   previsto; planejar com 50% de folga para refazer. Se faltar saldo, cortar nesta ordem: espada em camada, capa em
   camada, fogo-fátuo, livro. O plano é o Tier 1 (2.000 gerações por mês).
6. **Licença e origem.** O PixelLab permite uso comercial e proíbe usar a arte para treinar outra IA. Os originais ficam em
   `assets-raw/pixellab/`, fora do git; tudo que entra no app é registrado em `scripts/action-sprites/LICENSES.md`. O token
   do MCP fica só no `~/.claude.json`, nunca em arquivo do repositório.
7. **Onde o combate aparece:** a faixa de 420 px dentro do Pomodoro continua, com uma vista maior ao abrir o combate. O
   herói e os monstros têm a mesma escala e a mesma câmera em todas as telas. Também era uma sugestão, adotada na prova.
8. **Uma região abre pelo nível ou ao terminar a anterior**, para ninguém ficar parado esperando o nível 35 (ver
   [o arco da campanha](../FASE-10-AVENTURA-CAMPANHA.md)).

## Consequências

- Todo novo personagem ou cenário passa pelos scripts de `scripts/action-sprites/`, que carregam a paleta e os retoques.
- O custo em gerações é previsível por frente, e o limite de 1,5 vez o previsto impede estouro silencioso.
- O app depende de uma paleta sem licença declarada até a resposta do autor.
- O caminho 3D → pixel do herói (`hero/aprendiz-px`) fica como legado; o equipamento do herói (roupas por tier, capa e
  espada) foi adiado e segue como o requisito AV12.
- Os textos dos pedidos, os números de gasto real por etapa e as rodadas da prova ficam no histórico do git (documentos
  `FASE-10-ARTE-DIRECAO`, `FASE-10-PROVA-PIXELLAB`, `FASE-10-PIXELLAB-PLANO` e `FASE-10-PIXELLAB-PEDIDOS`, removidos em
  20/12/2026).
