import type { CallToolResult, McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';
import type { OutsideAccess } from '../shared/auth/outside-keys.service';
import {
  DEPTH_NAMES,
  STUDY_LIMITS as LIMIT,
  type StudyAssistantService,
} from './study-assistant.service';
import { CHANGE, CREATE, READ } from './tool-kinds';

const trackId = z.string().regex(/^[a-f\d]{24}$/i, 'Use o id que `listar_trilhas` devolve.');
const moduleId = z.string().trim().min(1).max(60).describe('O id que `ver_trilha` devolve');
const cardId = z.string().regex(/^[a-f\d]{24}$/i, 'Use o id que `ver_trilha` devolve.');
const moduleFields = {
  titulo: z.string().trim().min(1).max(LIMIT.moduleTitle),
  resumo: z.string().trim().max(LIMIT.moduleSummary).optional(),
  minutos: z.number().int().min(LIMIT.minMinutes).max(LIMIT.maxMinutes).optional(),
  objetivos: z.array(z.string().trim().min(1).max(LIMIT.objective)).max(LIMIT.objectives).optional(),
};
const newModule = z.object(moduleFields);
const front = z.string().trim().min(1).max(LIMIT.front);
const back = z.string().trim().min(1).max(LIMIT.back);

const fromTool = ({ titulo, resumo, minutos, objetivos }: z.infer<typeof newModule>) => ({
  title: titulo,
  summary: resumo,
  minutes: minutos,
  objectives: objetivos,
});

type Reply = (action: () => Promise<unknown>) => Promise<CallToolResult>;

/** As ferramentas da Academia. Apagar, revisar e concluir são no app. */
export function addStudyTools(
  server: McpServer,
  { userId, readNotes }: OutsideAccess,
  study: StudyAssistantService,
  reply: Reply,
): void {
  server.registerTool(
    'listar_trilhas',
    {
      title: 'Listar trilhas de estudo',
      description: 'As trilhas da Academia, com tema, objetivo e projeto ligado.',
      inputSchema: z.object({}),
      annotations: READ,
    },
    () => reply(() => study.list(userId)),
  );
  server.registerTool(
    'ver_trilha',
    {
      title: 'Ver uma trilha',
      description:
        'Os módulos de uma trilha. Com `modulo`, os resumos e flashcards dele: leia antes de criar, para não repetir.',
      inputSchema: z.object({ trilha: trackId, modulo: moduleId.optional() }),
      annotations: READ,
    },
    ({ trilha, modulo }) => reply(() => study.read(userId, trilha, modulo, readNotes)),
  );
  server.registerTool(
    'criar_trilha',
    {
      title: 'Criar trilha de estudo',
      description:
        'Cria uma trilha, só quando a pessoa pedir. Num livro, cada capítulo é um módulo, na ordem do sumário.',
      inputSchema: z.object({
        nome: z.string().trim().min(1).max(LIMIT.trackName),
        tema: z.string().trim().min(1).max(LIMIT.topic),
        objetivo: z.string().trim().max(LIMIT.goal).optional(),
        horasPorSemana: z.number().int().min(1).max(60).optional(),
        projeto: z.string().max(200).optional().describe('Nome de um projeto que já existe'),
        modulos: z.array(newModule).max(LIMIT.modules).default([]),
      }),
      annotations: CREATE,
    },
    ({ nome, tema, objetivo, horasPorSemana, projeto, modulos }) =>
      reply(() =>
        study.createTrack(userId, {
          name: nome,
          topic: tema,
          goal: objetivo,
          weeklyHours: horasPorSemana,
          project: projeto,
          modules: modulos.map(fromTool),
        }),
      ),
  );
  server.registerTool(
    'adicionar_modulos',
    {
      title: 'Adicionar módulos',
      description: 'Põe módulos no fim de uma trilha.',
      inputSchema: z.object({ trilha: trackId, modulos: z.array(newModule).min(1).max(LIMIT.modules) }),
      annotations: CREATE,
    },
    ({ trilha, modulos }) => reply(() => study.addModules(userId, trilha, modulos.map(fromTool))),
  );
  server.registerTool(
    'editar_modulo',
    {
      title: 'Editar módulo',
      description: 'Muda só os campos enviados. `objetivos` substitui a lista. Concluir é feito no app.',
      inputSchema: z.object({
        trilha: trackId,
        modulo: moduleId,
        ...moduleFields,
        titulo: moduleFields.titulo.optional(),
      }),
      annotations: CHANGE,
    },
    ({ trilha, modulo, titulo, resumo, minutos, objetivos }) =>
      reply(() =>
        study.updateModule(userId, trilha, modulo, {
          title: titulo,
          summary: resumo,
          minutes: minutos,
          objectives: objetivos,
        }),
      ),
  );
  addMaterialTools(server, userId, study, reply);
}

function addMaterialTools(
  server: McpServer,
  userId: string,
  study: StudyAssistantService,
  reply: Reply,
): void {
  server.registerTool(
    'guardar_resumo',
    {
      title: 'Guardar resumo',
      description:
        'Guarda o resumo de um módulo, no lugar do que houver no mesmo nível. Parta do que a pessoa anotou e diga no ' +
        'texto o que foi acrescentado por você.',
      inputSchema: z.object({
        trilha: trackId,
        modulo: moduleId,
        nivel: z.enum(DEPTH_NAMES).default('pratico'),
        texto: z.string().trim().min(1).max(LIMIT.summary),
        analogia: z.string().trim().max(LIMIT.analogy).default(''),
        pontos: z.array(z.string().trim().min(1).max(LIMIT.keyPoint)).max(LIMIT.keyPoints).default([]),
        pergunta: z
          .string()
          .trim()
          .max(LIMIT.checkQuestion)
          .default('')
          .describe('Para lembrar sem olhar'),
      }),
      annotations: CHANGE,
    },
    ({ trilha, modulo, nivel, texto, analogia, pontos, pergunta }) =>
      reply(() =>
        study.saveSummary(userId, trilha, modulo, {
          depth: nivel,
          text: texto,
          analogy: analogia,
          keyPoints: pontos,
          checkQuestion: pergunta,
        }),
      ),
  );
  server.registerTool(
    'criar_flashcards',
    {
      title: 'Criar flashcards',
      description:
        'Cria cartões para a revisão espaçada da Academia. Uma ideia por cartão: pergunta na frente, resposta curta no ' +
        'verso. Parta do que a pessoa anotou. Pergunta que já existe na trilha é pulada.',
      inputSchema: z.object({
        trilha: trackId,
        modulo: moduleId.optional(),
        cartoes: z
          .array(z.object({ frente: front, verso: back }))
          .min(1)
          .max(LIMIT.cards),
      }),
      annotations: CREATE,
    },
    ({ trilha, modulo, cartoes }) =>
      reply(() =>
        study.createCards(
          userId,
          trilha,
          modulo,
          cartoes.map(({ frente, verso }) => ({ front: frente, back: verso })),
        ),
      ),
  );
  server.registerTool(
    'editar_flashcard',
    {
      title: 'Editar flashcard',
      description: 'Corrige a frente ou o verso, sem mexer no andamento da revisão. Apagar é no app.',
      inputSchema: z.object({
        trilha: trackId,
        id: cardId,
        frente: front.optional(),
        verso: back.optional(),
      }),
      annotations: CHANGE,
    },
    ({ trilha, id, frente, verso }) =>
      reply(() => study.updateCard(userId, trilha, id, { front: frente, back: verso })),
  );
}
