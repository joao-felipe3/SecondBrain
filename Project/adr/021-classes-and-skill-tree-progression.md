# ADR-021: Equilíbrio das classes e segundo grau da árvore de habilidades

**Status:** ✅ Aceito (21/12/2026); implementado no mesmo dia, falta QA

## Contexto

As 4 classes e as 9 habilidades estão no código e todas têm efeito. A análise de 21/12 achou três problemas de desenho:

- **O Aventureiro perde para duas classes.** Ladino e Guardião têm tudo o que ele tem e mais bônus, sem desvantagem.
- **A árvore acaba cedo.** A exigência mais alta é de 10 Quests profundas, 5 Blocos Maker ou 21 dias ativos.
- **Os pontos sobram.** Há 1 ponto por nível e 9 habilidades; do nível 9 em diante não há onde gastar.

A gamificação é secundária: nada aqui pode criar tela, lista, escolha obrigatória ou cobrança.

## Proposta

### 1. Bônus do Aventureiro

**Versátil:** +5% de XP em toda tarefa concluída que não seja de manutenção. É menor que os +15% das outras classes e
vale sempre, sem condição. Ninguém perde o que já tem.

### 2. Um quarto degrau em cada ramo

| Ramo         | Habilidade     | Efeito                                                  | Requer             | Exigência                             |
| ------------ | -------------- | ------------------------------------------------------- | ------------------ | ------------------------------------- |
| Foco         | Segundo Fôlego | O Escudo de Concentração absorve 2 interrupções por dia | Maestria Profunda  | 30 Quests profundas e 20 Blocos Maker |
| Execução     | Âncora Longa   | A janela do Combo de Âncora ganha 10 minutos            | Abertura Relâmpago | 40 Quests profundas                   |
| Consistência | Raízes Fundas  | Mais 1 congelamento de chama por mês (2 com a Reserva)  | Aura Inabalável    | 90 dias ativos                        |

- Os efeitos protegem o ritmo em vez de somar XP, para o ganho não se acumular sobre o ganho.
- Cada um reaproveita uma regra que já existe; não há tela nova além de três cartões na árvore.
- A exigência é de meses de uso. Os números são provisórios e não foram comparados com o histórico real.

### 3. Pontos que sobram

Ficam como estão. Com a árvore completa, a tela troca a contagem de pontos por "Árvore completa".

## Alternativas consideradas

- **Desvantagem para Ladino e Guardião:** equilibra, mas tira algo de quem já escolheu.
- **Dois caminhos exclusivos no quarto degrau:** daria uma escolha de verdade, mas pede refazer escolhas, texto que
  compare os dois e mais manutenção. Pode vir depois.
- **Habilidades por classe:** triplica o conteúdo e prende a árvore à troca diária de classe.
- **Habilidades que mexem na Aventura:** misturaria a campanha, que ainda não passou pelo QA, com o ritmo de trabalho.

## Fora deste ADR

- A distância entre o nível 10 e o 35, em que só a roupa do Aventureiro muda (nos níveis 20 e 35).
- Roupas por nível para Mago, Ladino e Guardião.

## Consequências

- `SKILL_TREE_VERSION` passa a 2; quem já desbloqueou habilidades as mantém.
- O Escudo hoje guarda só o dia do último uso (`shieldUsedDay`); o Segundo Fôlego precisa guardar também a contagem.
- O Frontend precisa do nome das três habilidades novas e do texto de árvore completa.
