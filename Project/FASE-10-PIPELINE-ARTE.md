# Fase 10: pipeline de arte e animação do herói

Como confeccionar o herói em ação (lutar, defender, coletar ervas, fugir, esconder-se) e os monstros. Requisitos:
`REQUISITOS.md`, Fase 10, seção 6 (itens 43 a 54). Escrito em 07/12/2026. **Nada disto foi implementado ainda.**

> Em revisão desde 12/12/2026: ver [FASE-10-ARTE-DIRECAO.md](FASE-10-ARTE-DIRECAO.md).

## Decisões

| Tema                                | Decisão                                                                                             |
| ----------------------------------- | --------------------------------------------------------------------------------------------------- |
| Técnica                             | Modelo 3D usado só na produção; o app toca **quadros 2D prontos**. Nada de 3D em tempo real.        |
| Retrato atual                       | Continua na ficha, com o corpo vivo (peso, energia). O boneco novo é para as cenas de ação.         |
| Créditos de IA                      | O pipeline não usa o Gemini.                                                                        |
| Maxon (ZBrush, Cinema 4D, Redshift) | Fora: a licença de estudante proíbe uso comercial. O Redshift ainda pede 8 GB de memória de vídeo.  |
| Proporções                          | Intermediárias: cabeça um pouco maior, sem chibi extremo (as animações do Mixamo são para humanos). |

Isto substitui, para os bonecos de ação, o trecho do [ADR-015](adr/015-hero-actor-and-stage.md) que previa o rig de
combate com `scripts/hero-avatar/` e arte do Gemini. O ator (`heroActor.ts`) e a `COMBAT_STATE_MAP` continuam valendo.

## Programas

| Programa                        | Uso                                                       |
| ------------------------------- | --------------------------------------------------------- |
| Mixamo (no navegador, Adobe ID) | Esqueleto automático e animações prontas. Só bípedes.     |
| Blender                         | Modelo, materiais com cara de desenho, render por script. |
| Photoshop                       | Conceito e texturas.                                      |
| After Effects (opcional)        | Rastro de arma, impacto, poeira.                          |

## Etapas

1. **Conceito:** herói de frente e de lado, a partir dos retratos atuais.
2. **Modelo:** corpo simples de braços abertos no Blender; capa e arma em objetos separados.
3. **Esqueleto:** enviar só o corpo ao Mixamo.
4. **Animações:** baixar cada ação em FBX.
5. **Render:** script no Blender, câmera fixa de lado em três quartos, PNG com fundo transparente.
6. **Empacotar:** script gera folhas WebP e um manifesto JSON (quadros, fps, repetição).
7. **App:** player 2D; o `heroActor` escolhe a ação.

O usuário cuida do conceito, do visual, do Mixamo e da aprovação. O Claude cuida dos scripts, do player, da ligação
com o app e dos testes.

## Primeiro passo: prova com boneco de teste

Antes de modelar o herói, validar as etapas 4 a 7.

- [ ] No desktop: instalar o Blender e o Claude Code, clonar o repositório.
- [ ] Baixar do Mixamo o personagem "Y Bot" e quatro animações em FBX: parado, correr, golpe de espada, agachar para
      pegar algo.
- [ ] Script de render e de empacotamento.
- [ ] Player no `/hero-lab` tocando as quatro ações.
- [ ] Avaliar movimento, tamanho dos arquivos e fluidez no notebook; fixar o orçamento de tamanho (item 47).

## Máquinas

- **Desktop** (24 GB de RAM, GTX 1050): produção no Blender.
- **Notebook** (8 GB, Intel HD 520): é a referência de desempenho do app. Em 07/12/2026 não tinha Blender instalado
  (há só uma pasta vazia de uma instalação antiga).

## Cuidados

- Arquivos FBX crus do Mixamo **não vão para o git** (os termos não permitem redistribuí-los); só os quadros
  renderizados entram.
- A foto de referência do usuário e `Frontend/scripts/hero-avatar/work/` continuam fora do git e não são enviadas a
  nenhum serviço. A pasta `work/` não chega ao desktop pelo repositório.
- Registrar a origem e a licença de cada modelo, textura ou animação usada.

## Riscos

- **Estilo:** o modelo 3D parecer o herói pintado é o ponto mais difícil e decide se o caminho vale.
- **Capa:** o movimento precisa ser animado ou simulado à parte.
- **Agachar e coletar:** podem atravessar o corpo em proporções fora do padrão humano.
- **Mixamo:** é um serviço sem garantia de continuidade; guardar localmente o que for baixado.
