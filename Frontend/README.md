# SecondBrain — Frontend

Aplicativo Nuxt 4 (Vue 3, Vuetify, Pinia) de planejamento de estudos e tarefas, apresentado como uma **guilda
pintada**: cada tela é uma sala ilustrada, com a interface projetada sobre a arte (um mural de missões, uma
biblioteca de projetos, uma sala de campanhas com o calendário).

Planejamento, requisitos e decisões ficam em [`../Project/`](../Project): o estado do trabalho está em
`FRONTEND_REFACTORING_PLAN.md`, os requisitos em `REQUISITOS.md` e as decisões em `adr/`.

## Como rodar

```bash
npm install
npm run dev          # servidor de desenvolvimento
npm run test:unit    # testes (Vitest)
npm run build        # build de produção
npm run preview      # serve o build
npm run analyze      # build com o relatório do bundle (stats.html)
```

- O Nuxt e o backend usam a **porta 3000** por padrão. Rode um dos dois em outra porta, por exemplo
  `npx nuxt dev --port 3005`.
- O endereço da API vem de `NUXT_PUBLIC_API_BASE` (padrão `http://localhost:3000`) e o proxy de `/api/**` de
  `NITRO_API_PROXY`. O `.env` não vai para o Git.
- **Windows:** rode os testes a partir de um terminal cuja pasta atual comece com a letra do drive em
  **maiúscula** (`C:\...`). Com `c:\...` minúsculo todos os testes falham.

## Estrutura

| Pasta                                                        | O que tem                                                                                                                                                                                                                                       |
| ------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pages/`                                                     | rotas, só wrappers finos: `/` (saguão), `/tasks`, `/projects`, `/calendar` (`/task` é apelido de `/tasks`)                                                                                                                                      |
| `features/`                                                  | **um diretório por sala ou feature** (`hall`, `tasks`, `projects`, `calendar`, `shop`, `hero`, `loot`, `pomodoro`, `planning`, `settings`), cada um com `components/`, `composables/` e, quando há, `data/` (JSON gerado pelos scripts da sala) |
| `components/ui/`, `components/shared/`, `components/layout/` | peças reaproveitadas entre salas (pergaminho, selo de cera, campos, barra de salas). Em `components/shared/` fica só o que mais de uma feature usa (`fields/`, `NoticeHost`, `ConfirmHost`, `ReminderHost`, `SearchPalette`)                    |
| `composables/`                                               | só o que **mais de uma sala usa**: `api/`, `audio/` (`useGuildAudio`), `scene/` (geometria de cena e props compartilhados), `ui/` (avisos, confirmação, ícones, navegação) e `utils/`                                                           |
| `stores/`, `models/`                                         | estado global (Pinia) e tipos                                                                                                                                                                                                                   |
| `assets/`                                                    | CSS global e sprites de chama e vela (`img/`), dados compartilhados (`data/`)                                                                                                                                                                   |
| `public/`                                                    | só o que o servidor entrega: `imagens/` (cenas e recortes em `.webp`), `vfx/` (sons e vinhetas), `svg/`                                                                                                                                         |
| `art-source/`                                                | **fontes da arte** (PNGs grandes), fora de `public/`; veja o README da pasta                                                                                                                                                                    |
| `scripts/`                                                   | geradores em Python por sala (`hall-life`, `calendar-scene`, `mural-props`, `library-props`)                                                                                                                                                    |
| `build/`                                                     | utilitários do build (`prunePublic.ts`)                                                                                                                                                                                                         |
| `server/`                                                    | plugin do Nitro com a tela de carregamento                                                                                                                                                                                                      |
| `tests/unit/`                                                | testes; o Vitest só inclui essa pasta                                                                                                                                                                                                           |

**Onde pôr código novo:** se só uma sala usa, vai para `features/<sala>/`; se duas ou mais usam, para `components/` ou
`composables/`. O Tailwind lê `components/`, `features/` e `pages/` (veja `tailwind.config.js`).

## Convenções

- **Testes** vão em `tests/unit/*.spec.ts`. Um spec fora dessa pasta não roda.
- **Lógica fora do componente:** regras, datas e geometria ficam em `composables/` (ou em `features/<sala>/composables/`)
  como funções puras com teste; o componente só desenha.
- **Importe por caminho** (`~/composables/...`, `~/components/...`). Não há arquivos `index.ts` que reexportem
  pastas, e o Nuxt não deve ser tratado como se eles existissem.
- **Ícones:** os templates escrevem `mdi-nome`, mas o app carrega só os desenhos SVG listados em
  `composables/ui/mdiIcons.ts`. Ao usar um ícone novo, importe-o de `@mdi/js` e acrescente-o à tabela
  (o teste `mdi-icons.spec.ts` falha se faltar).
- **Vuetify** é importado por componente (o `vite-plugin-vuetify` cuida disso); não registre tudo no plugin.

## Pipeline de arte

A arte das salas é gerada e retocada fora do app e entra como `.webp` em `public/imagens/`:

1. as fontes em PNG ficam em `art-source/` (cenas grandes e mockups);
2. os scripts de `scripts/<sala>/` recortam objetos, geram vinhetas e escrevem os `.webp` e os dados
   (`assets/data/*.json`);
3. no build, `build/prunePublic.ts` tira de `public/` qualquer PNG grande ou atalho que tenha ido parar lá
   por engano, para não irem ao servidor.

Cada pasta de `scripts/` explica o fluxo no próprio README ou no cabeçalho dos scripts
(`scripts/hall-life/README.md` é o mais completo).
