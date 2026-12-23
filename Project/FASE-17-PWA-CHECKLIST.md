# Fase 17: app instalável e uso sem internet (item 15)

O site pode ser instalado no celular ou no computador, abre sem internet e guarda o que a pessoa fizer até a conexão
voltar.

Testado em 23/12/2026 no Chrome com um celular simulado de 390 × 844, o site de produção (`nuxt generate`) entregue pelo
Backend e um banco em memória, desligando o servidor de verdade no meio do uso. **Não** foi testado num aparelho.

O navegador só instala o app e guarda os arquivos num endereço **https** (ou em `localhost`). Pelo IP do computador na
rede de casa o site abre, mas sem esta parte: no celular ela depende da hospedagem.

## O que funciona sem internet

| O quê                        | Sem internet                                                                | Quando a conexão volta                                                |
| ---------------------------- | --------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| Abrir o app                  | Qualquer sala, com os dados da última vez                                   | Tudo é buscado de novo sozinho                                        |
| Check-in de humor            | Vale na hora e continua marcado se o app for reaberto                       | Entra com a hora em que foi respondido (até 7 dias)                   |
| Check-in da manhã            | Fica marcado; a Energia aparece depois, porque quem calcula é o servidor    | No mesmo dia vale normalmente; de um dia que passou, fica só o sono   |
| Descarga de ideias           | Aparece na lista como "Guardado neste aparelho"                             | Entra com a hora em que foi anotada                                   |
| Sessão de foco               | Começa, conta e termina com som; o pomodoro já soma na tarefa               | A sessão, o XP e o pomodoro entram uma vez só, com o horário original |
| Outras gravações             | Continuam precisando de conexão (criar ou concluir missão, planejar o dia…) | -                                                                     |
| Tela do combate durante foco | Fica parada: as regras do combate rodam no servidor                         | -                                                                     |
| Energia de 0 a 100 e pressão | Precisam de conexão                                                         | -                                                                     |
| Gráficos e cenas em 3D       | Só depois de terem sido abertos uma vez com internet                        | -                                                                     |

Enquanto não há conexão, uma faixa pequena no alto mostra "Sem conexão" e quantos registros estão guardados.

## Como instalar

- **Android e computador (Chrome ou Edge):** Configurações → Avisos → Instalar no aparelho. O botão só aparece quando o
  navegador permite.
- **iPhone:** no Safari, Compartilhar → Adicionar à Tela de Início. A mesma tela das configurações explica.

O ícone é o escudo do Salão de Crônicas, recortado da arte que já existia (`Frontend/scripts/app-icons.py`). Ele também
substitui o ícone padrão do Nuxt na aba do navegador.

## Etapas

- [x] 1. Manifesto, ícones, tela de abertura (Android) e botão de instalar
- [x] 2. Service worker: abre sem internet e atualiza sozinho quando o app é fechado e aberto
- [x] 3. Cópia das leituras no aparelho e fila do que foi feito sem internet
- [x] 4. Servidor aceita a hora original e ignora o reenvio repetido
- [ ] 5. Conferir num celular de verdade, depois da hospedagem

## Corrigido no caminho

- O pensamento capturado durante o foco dizia "capturado na Caixa de Descarga", mas ficava preso no navegador. Agora
  chega, e os que estavam presos são enviados na primeira abertura.
- Uma sessão de foco que chegava atrasada encerrava o combate do foco em andamento.

## Limites conhecidos

- O pomodoro somado à tarefa pode contar um a mais se a conexão cair no instante exato entre o servidor somar e responder.
  As sessões, os check-ins e os pensamentos não têm esse risco.
- Os dados guardados ficam no aparelho sem senha própria: quem tem o celular desbloqueado consegue ver. "Sair" apaga a
  cópia.
- No iPhone a tela de abertura é preta, sem o escudo: a Apple exige uma imagem para cada tamanho de tela.

## Para conferir no aparelho

- [ ] Instalar e abrir pelo ícone, em tela cheia
- [ ] Ligar o modo avião, fechar e abrir de novo
- [ ] Em modo avião: check-in da manhã, humor, uma ideia na Descarga e um foco inteiro
- [ ] Desligar o modo avião e ver o aviso de que os registros chegaram
- [ ] Usar com sinal fraco (elevador, metrô): em até 10 segundos aparece a cópia guardada
