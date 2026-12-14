# Fase 10: o que falta corrigir e fazer

Levantamento de 11/12/2026, na branch `fix/phase-10-wiring` (commit `3a8a6bb5`). Foi feito pela leitura do código; no
navegador só o combate ligado ao Pomodoro foi testado. Este documento vale mais que as marcas `[x]` do
[checklist](FASE-10-CHECKLIST.md) e que o "54/54" do [REQUISITOS](REQUISITOS.md).

- Parte 1: arte e animação (prioridade).
- Parte 2: correções de código.
- Parte 3: decisões suas.
- Parte 4: ordem sugerida.

## Parte 1: pipeline de arte (itens 43 a 54)

O plano continua o de [FASE-10-PIPELINE-ARTE.md](FASE-10-PIPELINE-ARTE.md): o 3D só serve para produzir, o app toca
quadros 2D prontos, sem Gemini. Mixamo dá esqueleto e animações, Blender modela e renderiza, Photoshop faz conceito e
textura.

### 1.1 Estado real

| Peça                                                                                  | Situação                                                                                                 |
| ------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| Blender                                                                               | Instalado no desktop (5.1). 17 GB livres no disco C.                                                     |
| Photoshop                                                                             | Não encontrado em `C:\Program Files\Adobe` neste desktop (há After Effects e Media Encoder).             |
| [blender_render.py](../scripts/action-sprites/blender_render.py)                      | Reescrito na Etapa 1 e rodado com o Y Bot.                                                               |
| [pack_sprites.py](../scripts/action-sprites/pack_sprites.py)                          | Feito na Etapa 0. Testado com PNGs de teste, não com renders do Blender.                                 |
| Importação dos FBX do Mixamo                                                          | Feita pelo mesmo script; um comando: `python scripts/action-sprites/build.py ybot`.                      |
| [ActionSpritePlayer.vue](../Frontend/features/hero/components/ActionSpritePlayer.vue) | Toca uma tira horizontal. Falta a camada de equipamento (seção 1.2).                                     |
| Desenhos do herói                                                                     | Círculos provisórios, 4 das 9 ações (`idle`, `attack`, `hit`, `victory`). O boneco de teste já tem as 9. |
| Desenhos de monstro                                                                   | Nenhum. O app mostra um emoji.                                                                           |
| Prova com o boneco de teste (item 44)                                                 | Pronta para você avaliar: `/hero-lab?sheet=hero/ybot&size=256`.                                          |

### 1.2 Problemas no que já foi escrito

Player e palco:

- [x] **Círculo azul no lugar do retrato** (item 54). O palco mostra o retrato enquanto não existir `sprites/hero/aprendiz/`.
- [x] **Ataque toca uma vez e congela.** `attack` repete.
- [x] **Troca de monstro não recarrega o desenho.** O player relê o manifesto quando o endereço muda.
- [ ] **Nada se mexe no seu Windows.** Com os efeitos de animação desligados, o player fica no primeiro quadro (ver
      decisão A1). Só o `/hero-lab` já toca mesmo assim.
- [x] **Arte pequena sairia serrilhada.** Sem `pixelated`.
- [x] **Pixel art no combate do foco** (13/12/2026). O palco usa a `PixelArena` recortada no meio da sala. O herói em
      pixel art só tem a roupa de aprendiz e a espada de treino: roupas por tier, capa e espada curta não aparecem.
      A arena anima mesmo com os efeitos do Windows desligados (decisão A1, tomada em 13/12/2026).
- [ ] **Equipamento não aparece** (item 51). As camadas são elementos vazios, sem imagem.
- [x] **Palco feio e minúsculo** (12/12/2026). Lutadores eram quadros de 84 px com o corpo ocupando metade, o monstro
      de costas para o herói, sem cenário. Agora: cada ator escalado pela altura do corpo (`anchor` no manifesto, gravado
      por [bounds.py](../scripts/action-sprites/bounds.py) ao fim do `build.py`) e com os pés no chão; monstro espelhado;
      parede com tochas, chão, sombras e vinheta; o monstro pisca e o dano sobe a cada golpe, o crítico treme o palco, a
      interrupção faz o herói piscar; inimigo vencido cai e o herói comemora. Bancada em `/hero-lab` (Palco do combate).
- [ ] **Queda do goblin afunda no chão.** O último quadro de `defeat` fica abaixo da linha dos pés (o corpo desce no
      render). Ver junto com a revisão da arte dos monstros.
- [ ] **Asas do chefe cortadas no topo do quadro.** Renderizar o chefe com mais margem.
- [ ] **Dragão fica para uma fase futura** (13/12/2026). Na Fase 10 o chefe em pixel art será um inimigo épico,
      mas menor que um dragão: o Cavaleiro Vazio, já na arena do `/hero-lab`.

Ligação com o combate (item 50):

- [ ] O combate só usa 4 situações. `run`, `hit`, `victory`, `flee` e `hide` nunca são disparadas por ele.
- [ ] Monstro não tem ação de derrota.

Script de render:

- [x] Procura ações já chamadas `idle`, `run`… em um `.blend` pronto. O Mixamo não entrega com esses nomes.
- [x] Ação que falta é pulada em silêncio, e o script termina como se tivesse dado certo.
- [x] Câmera em posição fixa no código, sem enquadrar o personagem; a escala do FBX importado pode deixá-lo fora do
      quadro.
- [x] Escolhe Cycles quando existe, que é lento na GTX 1050. Para visual de desenho, usar Eevee.
- [x] Renderiza todos os quadros, sem opção de pular (ex.: de 30 para 12 por segundo).
- [ ] Não separa camadas de equipamento.
- [x] Conferir a troca de ação no Blender 5.1, que mudou o sistema de ações nas versões recentes.

### 1.3 Etapas

Cada etapa só começa quando a anterior passa no critério.

#### Etapa 0: arrumar o terreno (Claude, sem depender de arte)

- [x] Palco mostra o `HeroAvatar` enquanto não houver arte final.
- [x] Corrigir no player o ataque em repetição, a recarga do manifesto e o serrilhado.
- [x] Escrever o empacotador de verdade (Pillow já instalado): PNGs → folha WebP + `manifest.json`, com erro se passar do
      orçamento ou se faltar ação.

**Pronto quando:** o empacotador gera uma folha a partir de PNGs de teste e o `/hero-lab` a toca.

Concluída em 11/12/2026. Para empacotar e ver:

```
python scripts/action-sprites/pack_sprites.py --frames <pasta> --actor hero/ybot --require idle,run,attack,gather
```

e abrir `/hero-lab?sheet=hero/ybot&size=256`.

#### Etapa 1: prova com o boneco de teste (item 44)

É o portão da fase: se o movimento ou o peso não agradarem, muda-se o plano antes de modelar.

Você:

- [x] Entrar no [Mixamo](https://www.mixamo.com) com a conta Adobe.
- [x] Baixar o personagem **Y Bot** (FBX, pose em T, com malha).
- [x] Baixar quatro animações em FBX **sem malha**, 30 fps, com "In Place" nas de deslocamento: parado, correr, golpe de
      espada, agachar para pegar algo.
- [x] Salvar em `assets-raw/mixamo/` com os nomes `ybot.fbx`, `idle.fbx`, `run.fbx`, `attack.fbx`, `gather.fbx`. A pasta
      já está fora do git.

Claude:

- [x] Script que importa os FBX, renomeia as ações e salva o `.blend`.
- [x] Corrigir o render: câmera ortográfica 3/4 com enquadramento automático, Eevee, fundo transparente, passo de quadros,
      erro quando faltar ação.
- [x] Um comando único que faz importar, renderizar e empacotar (item 46).
- [x] Tocar as ações no `/hero-lab`.
- [ ] Tocar as ações no palco do combate (o palco ainda procura `hero/aprendiz`).

Juntos:

- [ ] Avaliar movimento, tamanho dos arquivos e fluidez no notebook (Intel HD 520).
- [ ] Fixar o orçamento (item 47). Ponto de partida: quadro de 256 px, 12 a 16 quadros por ação, até 250 KB por folha. Em
      tira única, o WebP aceita no máximo 63 quadros de 256 px.

**Pronto quando:** você aprovar o movimento e o orçamento estiver anotado.

Resultado em 11/12/2026 (quadros de 256 px, orçamento de 250 KB por folha):

| Ação      | Animação usada                      | Quadros | Tamanho |
| --------- | ----------------------------------- | ------- | ------- |
| `idle`    | 2hand Idle (8 fps)                  | 38      | 173 KB  |
| `run`     | Run With Sword, travada no lugar    | 12      | 54 KB   |
| `attack`  | Stable Sword Outward Slash          | 24      | 123 KB  |
| `defend`  | Sword And Shield Block, ida e volta | 12      | 55 KB   |
| `hit`     | Standing React Small From Headshot  | 12      | 70 KB   |
| `victory` | Victory (8 fps)                     | 36      | 175 KB  |
| `gather`  | Standing To Crouched, ida e volta   | 14      | 56 KB   |
| `flee`    | Run With Sword, espelhada           | 12      | 54 KB   |
| `hide`    | Crouching Idle (8 fps)              | 20      | 57 KB   |

A espada é uma lâmina provisória. As nove ações do herói têm animação. `gather` ainda improvisa com o agachar, sem o
gesto de pegar algo do chão.

#### Etapa 2: conceito do herói Aprendiz (item 45)

- [x] Folha de frente, lado e costas em `assets-raw/concept/turnaround-1.png` (fora do git), gerada com o Gemini a
      partir de [tier-aprendiz.webp](../Frontend/public/imagens/hero/tier-aprendiz.webp). Cabeça um pouco maior, sem
      chibi. Aprovada em 11/12/2026.
- [x] Objetos separados: espada e manto. O gato fica fora.

#### Etapa 3: modelo e teste de estilo

É o maior risco: o boneco 3D parecer o herói pintado.

- [x] Corpo de braços abertos no Blender, montado por [hero_model.py](../scripts/action-sprites/hero_model.py) a
      partir das medidas da folha. Saída em `assets-raw/models/aprendiz.blend`.
- [x] O desenho da folha é projetado sobre a malha, com um degrau leve de sombra e contorno.
- [x] Render parado ao lado do retrato: `assets-raw/models/previa/comparacao.png`.

**Pronto quando:** você reconhecer o herói. Se não, ajustar antes de animar.

#### Etapa 4: esqueleto e as 9 ações (item 49)

- [x] Casca única para o esqueleto automático: [hero_mixamo.py](../scripts/action-sprites/hero_mixamo.py) gera
      `assets-raw/models/aprendiz-mixamo.fbx`, sem textura.
- [x] Você: enviar essa casca ao Mixamo (esqueleto "No Fingers (25)") e baixar em FBX, pose em T, com malha.
- [x] Claude: transferir os pesos ([hero_rig.py](../scripts/action-sprites/hero_rig.py); as animações já baixadas
      encaixaram, sem baixar de novo). Se não para o boneco pintado e reaproveitar as animações já baixadas. Se não
      encaixarem, baixar de novo com o herói carregado no Mixamo. Termos de busca:

| Ação      | Buscar              | Repete? | Quando aparece (proposta)                  |
| --------- | ------------------- | ------- | ------------------------------------------ |
| `idle`    | idle                | sim     | sem combate                                |
| `run`     | running             | sim     | entrada no combate                         |
| `attack`  | sword slash         | sim     | `CHARGING` (lento) e `FLOW_STATE` (rápido) |
| `defend`  | block               | sim     | `INTERRUPTED`                              |
| `hit`     | hit reaction        | não     | interrupção que custa Sanidade             |
| `victory` | victory             | não     | inimigo derrotado                          |
| `gather`  | picking up          | sim     | pausa curta                                |
| `flee`    | running (de costas) | não     | Recuo ao Acampamento                       |
| `hide`    | crouch idle         | sim     | foco pausado                               |

- [x] Claude: render e empacotamento (nove folhas, 48 a 168 KB cada, em `hero/aprendiz`; você aprovou o movimento).
      Capa e espada seguem de teste (a capa fica para a Etapa 7).

**Pronto quando:** as 9 folhas passam no orçamento.

#### Etapa 5: ligar no app (itens 48, 50 e 54)

- [x] Palco usa as folhas finais; o retrato continua na ficha e como reserva.
- [x] Mapear os eventos da tabela acima, sem `pendingArt` sobrando.
- [ ] Mostrar o palco também na pausa, se `gather` ficar na pausa.
- [ ] Pausar a animação fora da tela e medir no notebook.

**Pronto quando:** uma sessão de foco inteira passa por todas as ações no navegador.

#### Etapa 6: monstros (item 52)

Cada um com `idle`, `attack`, `hit`, `flee` e uma ação nova de derrota, em `Frontend/public/sprites/monsters/<tipo>/`.

- [x] Goblin: peças rígidas presas ao esqueleto do Y Bot ([monsters.py](../scripts/action-sprites/monsters.py)), animações do
      Mixamo; 5 ações, 47 a 108 KB.
- [x] Slime: gota animada por fórmula (esticar e achatar), 14 a 21 KB por ação.
- [x] Golem e chefe (demônio-dragão com asas e cauda) com as mesmas ações; o chefe vai até 183 KB.
- [ ] Você: olhar os quatro no combate e dizer o que muda (forma, cor, tamanho). A arte é de formas simples, sem textura.
- [ ] `defeat` e `flee` dos monstros estão prontos, mas o combate ainda não os dispara (só `idle`, `hit` e `attack`).
      O `hit` repete, porque o combate o usa durante a carga.

#### Etapa 7: equipamentos e tiers (item 51)

- [x] Cada equipamento renderizado sozinho, com a mesma câmera e os mesmos quadros, e empilhado pelo player: capa
      (`manto-azul`, atrás do corpo), arma (`espada-curta`, ou a espada de treino quando nada está equipado). Montados por
      [hero_gear.py](../scripts/action-sprites/hero_gear.py); o player carrega só as camadas que o manifesto conhece.
- [x] Tiers como nova roupa no mesmo esqueleto (Escudeiro, Aventureiro, Veterano, Lendário): cascas coladas ao corpo
      pintado, mais ombreiras, tabardo e circlete, seguindo as pinturas de `tier-*.webp`. O tier vem do nível.
- [ ] Você: olhar cada tier no laboratório (`/hero-lab?sheet=hero/aprendiz&size=256`, botões de tier) e dizer o que muda.
- [ ] O gato (`familiar`) continua só no retrato: não tem esqueleto. Fica de fora do palco.
- [ ] A capa é rígida: acompanha o tronco, mas não balança.

#### Etapa 8: fechamento (itens 43 e 53)

- [ ] Origem e licença de cada modelo, textura e animação em [LICENSES.md](../scripts/action-sprites/LICENSES.md).
- [ ] Conferir que nenhum FBX, `.blend` pesado ou foto de referência entrou no git.

## Parte 2: correções de código

### 2.1 Não funciona

- [x] **Diário sem as missões vencidas** (item 30). Nada grava entradas do tipo `victory`.
      [chronicles.service.ts](../Backend/src/chronicles/chronicles.service.ts)
- [x] **Concluir tarefa fora do foco não derrota o inimigo.** Só o da última missão em combate cai.
      [combat-events.listener.ts](../Backend/src/combat/listeners/combat-events.listener.ts)
- [x] **Retentativas nunca rodam** (itens 2 e 3). O job volta para a fila e ninguém o executa, nem na subida do app. Após
      3 falhas, usar o gerador local para a tarefa não ficar sem inimigo.
      [rpg-queue.service.ts](../Backend/src/rpg/services/rpg-queue.service.ts)
- [x] **Interrupção no Bloco Maker trava o dano até o fim do bloco.** O cronômetro segue, o combate não volta.
      [usePomodoro.ts](../Frontend/composables/usePomodoro.ts)
- [x] **Desligar o push não avisa o Backend.** O pedido vai para o endereço do Frontend e com o corpo em formato errado.
      [usePushNotifications.ts](../Frontend/composables/usePushNotifications.ts)
- [x] **Sanidade só cai.** Recupera apenas pelo Roguelite, desligado por padrão (decisão B1).
- [x] **Geração de inimigo pela IA voltou vazia** na única chamada real observada (11/12/2026). Suspeita, não
      confirmada: o limite de 300 tokens de saída em `rpg-queue.service.ts` é curto para o modelo (elevado para 1024).

### 2.2 Feito pela metade

- [x] Bardo sem limite semanal (cada clique chama o Gemini) e com vitórias de qualquer época (item 33).
- [x] Cena com o Mestre: a opção padrão "Equilibrado" sobrescreve pesos do plano do dia ajustados à mão (item 37).
- [x] Escolha Narrativa repetível, gerando relíquias duplicadas, e sem abrir sozinha na conclusão (item 32).
- [x] Arco de Treino muda só os nomes dos atos (item 35).
- [x] Atos contam só tarefas concluídas, sem ondas, marcos ou Boss Gate (item 27).
- [x] Energia baixa não sugere pausa nem recuperação (item 19).
- [x] Webhook do GitHub sem limite de requisições (item 12).
- [x] Regeneração do chefe se perde ao clicar em "Parar" (item 13).
- [x] Perda de Sanidade por prazo ignora a classe (Ladino e Guardião deveriam perder menos).
- [x] Horário de silêncio manual sem campo nas configurações (item 17).
- [x] Habilidades desbloqueadas sem destaque no combate e no plano do dia.
- [x] Saguão sem aviso de crônica nova (item 29).
- [x] "Decomposição tática" virou só mais dano crítico.

### 2.3 Documentos e configuração

- [ ] Corrigir as marcas do checklist e o "54/54" do REQUISITOS, cujas 54 linhas seguem ⬜.
- [ ] Atualizar o [FASE-10-PIPELINE-ARTE.md](FASE-10-PIPELINE-ARTE.md) com o estado da Parte 1.
- [ ] Pôr `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` e `GITHUB_WEBHOOK_SECRET` no `Backend/.env`.

### 2.4 Nunca testado de verdade

- [ ] Notificação push chegando com o app fechado.
- [ ] Webhook recebendo um `push` real do GitHub.
- [ ] Bardo e geração de inimigo com o Gemini real (gasta crédito: só com o seu ok).

## Parte 3: decisões suas

| #   | Pergunta                                                                                                                           | Recomendação                                                      |
| --- | ---------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| A1  | A animação do combate deve tocar mesmo com os efeitos do Windows desligados? O item 48 pede para respeitar a redução de movimento. | Sim, como no Saguão. O "Modo minimalista" já serve para desligar. |
| A2  | Vale a tabela de quando cada ação aparece (Etapa 4)?                                                                               | Sim.                                                              |
| A3  | O Photoshop fica em qual máquina?                                                                                                  | Se só no notebook, fazer lá o conceito e as texturas.             |
| B1  | Como a Sanidade se recupera?                                                                                                       | Um pouco a cada foco concluído e parte ao virar o dia.            |
| B2  | O Modo Gentil deve calar o alerta de prazo? Hoje cala.                                                                             | Não: avisar sem tirar Sanidade.                                   |
| B3  | Criar inimigos para as tarefas antigas?                                                                                            | Sim, com o gerador local, sem IA.                                 |

## Parte 4: ordem sugerida

1. Etapa 0 da arte (retrato no palco, player e empacotador).
2. As seis correções de 2.1, enquanto você baixa os arquivos do Mixamo.
3. Etapa 1: a prova.
4. Etapas 2 a 5: o herói.
5. Seção 2.2 e documentos, em paralelo com as etapas 6 a 8.
