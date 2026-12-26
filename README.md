# SecondBrain

Aplicativo de planejamento de estudos e tarefas, apresentado como uma **guilda pintada**: cada tela é uma sala
ilustrada (um saguão, um mural de missões, uma biblioteca de projetos e uma sala de campanhas com o calendário), com a
interface projetada sobre a arte.

Um objetivo SMART vira uma **WBS** (pacotes de 8 a 80 horas), os pacotes são distribuídos em **ondas** (Rolling Wave) e
cada onda é detalhada em **micro-tarefas** de 1 a 4 pomodoros quando chega a vez dela. A IA (Gemini) ajuda a gerar
perguntas, a WBS, as missões e a auditar o desvio entre o planejado e o gerado.

## Estrutura do repositório

| Pasta        | O que tem                                                                                                      |
| ------------ | -------------------------------------------------------------------------------------------------------------- |
| `Frontend/`  | Nuxt 4 (Vue 3, Vuetify, Pinia). Veja [`Frontend/README.md`](Frontend/README.md).                               |
| `Backend/`   | NestJS + MongoDB (Mongoose) + Gemini. Veja [`Backend/README.md`](Backend/README.md).                           |
| `Desktop/`   | Guardião do OS em Tauri (Rust). Veja [`Desktop/README.md`](Desktop/README.md).                                 |
| `Extension/` | Extensão do Guardião para Chrome e Edge. Veja [`Extension/README.md`](Extension/README.md).                    |
| `Project/`   | Documentação: requisitos, decisões (`adr/`), arquitetura (`architecture/`), performance e o plano do Frontend. |
| `scripts/`   | Ferramentas soltas do repositório (hoje, a visualização do grafo do código).                                   |
| `.github/`   | Pipelines de CI (lint, testes, build, segurança, indexação da documentação) e Dependabot.                      |
| `.husky/`    | Hooks do Git: valida a mensagem do commit, formata, roda testes e build antes do push.                         |

Na raiz ficam só as ferramentas de commit (`package.json`, `commitlint.config.js`, `.prettierrc`); o Backend e o
Frontend têm cada um o seu `package.json`.

## Como rodar

Precisa de Node 20 ou mais novo e de um MongoDB acessível.

```bash
npm install                  # na raiz: instala os hooks de commit (husky, prettier, commitlint)

# Backend (porta 3000)
cd Backend
npm install
# crie Backend/.env com, no mínimo, MONGODB_URI e GEMINI_API_KEY (as demais variáveis estão no README do Backend)
npm run start:dev            # abre um banco de teste, separado do de uso (Project/DEPLOY.md, "Ambiente de teste")

# Frontend (em outro terminal; porta 3005 porque o Backend usa a 3000)
cd Frontend
npm install
npx nuxt dev --port 3005
```

O Frontend lê o endereço da API em `NUXT_PUBLIC_API_BASE` (padrão `http://localhost:3000`).

## Testes

```bash
npm run test:backend         # na raiz: Jest do Backend
cd Frontend && npm run test:unit
```

No Windows, rode os testes do Frontend num terminal cuja pasta atual comece com a letra do drive em **maiúscula**
(`C:\...`); com `c:\...` minúsculo todos falham.

## Commits e CI

- Mensagens seguem o [Conventional Commits](https://www.conventionalcommits.org/) (`feat(tasks): ...`), com linhas de
  até 100 caracteres.
- O commit formata os arquivos alterados; o push roda testes e build e só passa se tudo estiver verde.
- As decisões de arquitetura estão em [`Project/adr/`](Project/adr) e o acompanhamento dos requisitos em
  [`Project/REQUISITOS.md`](Project/REQUISITOS.md).
