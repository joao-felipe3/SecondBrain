# Fase 17: modo privado (item 10)

Um interruptor em **Configurações → Avisos → Modo privado**, desligado por padrão. Ligado, o que aparece por cima de
outros programas ou na tela bloqueada não mostra o texto das missões nem das regras. As salas do app continuam iguais.

Testado em 23/12/2026 no Chrome, com um banco em memória. **Não** foi testado com o Guardião instalado nem num celular.

## O que muda

| Onde                                     | Desligado                                 | Ligado                                                                 |
| ---------------------------------------- | ----------------------------------------- | ---------------------------------------------------------------------- |
| Aviso de prazo                           | Um por missão, com o nome                 | Um só: "2 missões vencem hoje."                                        |
| Sugestão de voltar ao foco               | Retomar "nome da missão"                  | Retomar a missão em andamento                                          |
| Push de ameaça (app fechado)             | Um por missão, com o nome                 | Um só: "2 missões vencem em menos de 24h."                             |
| Tela da intenção (Guardião e extensão)   | O nome da missão ou a frase da regra      | "Terminar a sessão de foco", ou "O que eu vim fazer aqui?" com a regra |
| Aviso de cota do Guardião                | O nome e a frase da regra                 | A categoria e os minutos usados                                        |
| Encerrar o dia, revisão semanal e pausas | Já não citavam nada que a pessoa escreveu | Igual                                                                  |

O texto é tirado no servidor antes de sair, então o Guardião e a extensão já instalados respeitam o modo sem versão nova.
O Guardião percebe a troca na próxima sincronização.

Se o app abrir sem conseguir ler as configurações, os avisos também saem sem os nomes.

## O que continua aparecendo

- O nome do site ou programa coberto, e o nome da recompensa nos botões de passe da Taverna: é por ele que se escolhe.
- Dentro das salas, os nomes das missões.

## QA

- [ ] Ligar o modo e salvar; com uma missão vencendo hoje, o aviso mostra só a contagem
- [ ] Com o Guardião aberto e um foco rodando, abrir uma fonte: a tela não mostra o nome da missão
- [ ] O mesmo no navegador com a extensão
- [ ] Desligar o modo: os nomes voltam
- [ ] No celular (depois da hospedagem), o push na tela bloqueada não mostra o nome da missão
