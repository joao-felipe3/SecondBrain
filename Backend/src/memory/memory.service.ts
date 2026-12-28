import { Injectable, Logger, OnApplicationBootstrap, OnModuleInit } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { estimateTokens } from '../ai/context/context-window';
import { costOf } from '../ai/services/core/ai-pricing';
import { GeminiExecutorService } from '../ai/services/core/gemini-executor.service';
import { BrainDumpItem } from '../cognitive/schemas/brain-dump-item.schema';
import { runsBackgroundWork } from '../config/env';
import { Note } from '../notes/note.schema';
import { ProjectRepository } from '../projects/repositories/project.repository';
import { userIdOr } from '../shared/user/default-user';
import { JobQueue } from '../shared/jobs/job-queue.service';
import { rankByBm25 } from '../shared/text/lexical-search';
import { TaskRepository } from '../tasks/repositories/task.repository';
import {
  MEMORY_MODEL,
  MEMORY_TUNING,
  MEMORY_VERSION,
  documentInput,
  dumpDraft,
  hashOf,
  mergeRankings,
  noteDraft,
  packVector,
  queryInput,
  similarity,
  taskDraft,
  type MemoryDraft,
  type MemoryKind,
} from './memory.rules';
import { MemoryItem, MemoryState } from './memory.schema';

const SYNC_JOB = 'memory.sync';
const PREPARE_JOB = 'memory.prepare';
const MINUTE_MS = 60_000;
const WRITE_BATCH = 200;
const PREPARE_BATCH = 20;
/** Tantas falhas seguidas são um problema do serviço, e não de um texto: para e tenta mais tarde. */
const GIVE_UP_AFTER = 3;

export interface MemoryHit {
  kind: MemoryKind;
  sourceId: string;
  title: string;
  text: string;
  at: Date;
  /** Nome do projeto de onde veio, se ele ainda existe. */
  project: string | null;
}

export interface MemoryStatus {
  enabled: boolean;
  tasks: number;
  dumps: number;
  notes: number;
  /** Já guardados, esperando o preparo para a busca por sentido. */
  waiting: number;
  /** Quanto custaria ligar agora; só com a memória desligada. */
  estimate: { texts: number; usd: number } | null;
}

type Row = Pick<
  MemoryItem,
  'kind' | 'sourceId' | 'title' | 'text' | 'projectId' | 'at' | 'vector' | 'version'
>;

/**
 * Memória do que a pessoa já fez e anotou (Fase 16, ADR-035; Fase 17B, item 19): tarefas concluídas, Descarga e notas
 * não particulares, só depois que ela liga. O texto entra na hora; o vetor da busca por sentido vem depois, pela fila.
 */
@Injectable()
export class MemoryService implements OnModuleInit, OnApplicationBootstrap {
  private readonly logger = new Logger(MemoryService.name);

  constructor(
    @InjectModel(MemoryItem.name) private readonly items: Model<MemoryItem>,
    @InjectModel(MemoryState.name) private readonly states: Model<MemoryState>,
    @InjectModel(BrainDumpItem.name) private readonly dumps: Model<BrainDumpItem>,
    @InjectModel(Note.name) private readonly notes: Model<Note>,
    private readonly tasks: TaskRepository,
    private readonly projects: ProjectRepository,
    private readonly queue: JobQueue,
    private readonly executor: GeminiExecutorService,
  ) {}

  onModuleInit(): void {
    this.queue.register(SYNC_JOB, ({ userId }) => this.sync(String(userId)));
    this.queue.register(PREPARE_JOB, ({ userId }) => this.prepare(String(userId)));
  }

  /** Ao subir, confere o que mudou com o app desligado ou com um modelo novo. */
  async onApplicationBootstrap(): Promise<void> {
    if (!runsBackgroundWork()) return;
    for (const { userId } of await this.states.find({ enabled: true }).lean()) {
      await this.queueSync(userId);
    }
  }

  async isOn(userId: string): Promise<boolean> {
    const state = await this.states.findOne({ userId: { $eq: userId } }).lean();
    return state?.enabled === true;
  }

  async status(userId: string): Promise<MemoryStatus> {
    const mine = { userId: { $eq: userId } };
    const [enabled, tasks, dumps, notes, waiting] = await Promise.all([
      this.isOn(userId),
      this.items.countDocuments({ ...mine, kind: 'task' }),
      this.items.countDocuments({ ...mine, kind: 'dump' }),
      this.items.countDocuments({ ...mine, kind: 'note' }),
      this.items.countDocuments({ ...mine, version: { $ne: MEMORY_VERSION } }),
    ]);
    return {
      enabled,
      tasks,
      dumps,
      notes,
      waiting,
      estimate: enabled ? null : await this.estimate(userId),
    };
  }

  async turn(userId: string, on: boolean): Promise<MemoryStatus> {
    await this.states.updateOne(
      { userId: { $eq: userId } },
      { $set: on ? { enabled: true, erasedAt: null } : { enabled: false } },
      { upsert: true },
    );
    if (on) await this.queueSync(userId);
    return this.status(userId);
  }

  /** Desliga e apaga tudo o que foi guardado. As tarefas e as anotações continuam onde estão. */
  async erase(userId: string): Promise<MemoryStatus> {
    await this.states.updateOne(
      { userId: { $eq: userId } },
      { $set: { enabled: false, erasedAt: new Date() } },
      { upsert: true },
    );
    await this.items.deleteMany({ userId: { $eq: userId } });
    // uma gravação em andamento ainda pode aparecer na contagem, mas ela mesma se apaga em seguida (`save`)
    return { ...(await this.status(userId)), tasks: 0, dumps: 0, notes: 0, waiting: 0 };
  }

  /** Uma tarefa ou anotação mudou: guarda como está agora, ou tira o que não vale mais. */
  async refresh(userId: string, kind: MemoryKind, sourceId: string): Promise<void> {
    if (!(await this.isOn(userId))) return;
    const draft = await this.read(userId, kind, sourceId);
    if (!draft) return this.forget(kind, sourceId);
    if (await this.save(userId, [draft])) await this.queuePrepare(userId);
  }

  async forget(kind: MemoryKind, sourceId: string): Promise<void> {
    await this.items.deleteMany({ kind: { $eq: kind }, sourceId: { $eq: sourceId } });
  }

  /** Confere tudo: guarda o que falta ou mudou e tira o que não existe mais. Repetir dá o mesmo resultado. */
  async sync(userId: string): Promise<void> {
    if (!(await this.isOn(userId))) return;
    const drafts = await this.sources(userId);
    await this.save(userId, drafts);
    const wanted = new Set(drafts.map(({ kind, sourceId }) => `${kind}:${sourceId}`));
    const kept = await this.items
      .find({ userId: { $eq: userId } })
      .select('kind sourceId')
      .lean();
    const gone = kept.filter(({ kind, sourceId }) => !wanted.has(`${kind}:${sourceId}`));
    // confere de novo antes de tirar: pode ter entrado enquanto a lista era lida
    for (const { kind, sourceId } of gone) {
      if (!(await this.read(userId, kind, sourceId))) await this.forget(kind, sourceId);
    }
    await this.queuePrepare(userId);
  }

  /** Prepara alguns textos para a busca por sentido e, se sobrar, deixa o resto para a próxima vez. */
  async prepare(userId: string): Promise<void> {
    const waiting = { userId: { $eq: userId }, version: { $ne: MEMORY_VERSION } };
    const rows = await this.items
      .find(waiting)
      .sort({ failedAt: 1, at: -1 })
      .limit(PREPARE_BATCH)
      .select('kind sourceId title text hash')
      .lean();
    let failures = 0;
    let lastError: unknown;
    for (const { _id, kind, sourceId, hash, title, text } of rows) {
      // a pessoa pode desligar no meio: nenhum texto sai depois disso
      if (!(await this.isOn(userId))) return;
      // nota marcada como particular ou apagada durante o lote não vai ao Gemini
      if (kind === 'note' && !(await this.read(userId, kind, sourceId))) {
        await this.forget(kind, sourceId);
        continue;
      }
      try {
        const values = await this.executor.embedText(documentInput({ title, text }), MEMORY_MODEL);
        // se o texto mudou enquanto isso, este vetor não serve mais
        await this.items.updateOne(
          { _id, hash },
          { $set: { vector: packVector(values), version: MEMORY_VERSION, failedAt: null } },
        );
      } catch (error) {
        lastError = error;
        failures += 1;
        await this.items.updateOne({ _id }, { $set: { failedAt: new Date() } });
        if (failures >= GIVE_UP_AFTER) break;
      }
    }
    // a fila tenta de novo mais tarde; se desistir, a próxima mudança ou subida recomeça
    if (failures && (failures >= GIVE_UP_AFTER || failures === rows.length)) throw lastError;
    if (rows.length === PREPARE_BATCH) await this.queuePrepare(userId, 0);
  }

  /** As lembranças que mais têm a ver com a pergunta: por palavras e, se der, por sentido (item 10). */
  async search(
    userId: string,
    question: string,
    { projectId, now = new Date() }: { projectId?: string; now?: Date } = {},
  ): Promise<MemoryHit[]> {
    if (!(await this.isOn(userId))) return [];
    const rows: Row[] = await this.items
      .find({ userId: { $eq: userId } })
      .select('kind sourceId title text projectId at vector version')
      .lean();
    if (!rows.length) return [];
    const { candidates, shown, shownChars } = MEMORY_TUNING;
    const byWords = rankByBm25(
      rows.map((row) => ({ row, text: `${row.title} ${row.text}` })),
      question,
      candidates,
    ).map(({ row }) => row);
    const ranked = mergeRankings([byWords, await this.byMeaning(rows, question)], {
      projectId,
      now,
      limit: shown,
    });
    // apagar um projeto inteiro não avisa tarefa por tarefa: o que não existe mais sai daqui, e não vai para a IA
    const found: Row[] = [];
    for (const row of ranked) {
      if (await this.read(userId, row.kind, row.sourceId)) found.push(row);
      else await this.forget(row.kind, row.sourceId);
    }
    const ids = [...new Set(found.flatMap((row) => row.projectId ?? []))];
    const projects = ids.length ? await this.projects.find({ ids }) : [];
    const names = new Map(projects.map(({ id, name }) => [id, name]));
    return found.map(({ kind, sourceId, title, text, at, projectId: from }) => ({
      kind,
      sourceId,
      title,
      text: text.slice(0, shownChars),
      at,
      project: (from && names.get(from)) || null,
    }));
  }

  private async byMeaning(rows: readonly Row[], question: string): Promise<Row[]> {
    const ready = rows.filter((row) => row.vector && row.version === MEMORY_VERSION);
    if (!ready.length) return [];
    let query: number[];
    try {
      query = await this.executor.embedText(queryInput(question), MEMORY_MODEL);
    } catch (error) {
      this.logger.warn(`Busca só por palavras: ${error instanceof Error ? error.message : ''}`);
      return [];
    }
    return ready
      .map((row) => ({ row, score: similarity(query, bytesOf(row.vector)) }))
      .sort((a, b) => b.score - a.score)
      .slice(0, MEMORY_TUNING.candidates)
      .map(({ row }) => row);
  }

  private async read(userId: string, kind: MemoryKind, sourceId: string): Promise<MemoryDraft | null> {
    if (kind === 'task') {
      const task = await this.tasks.findById(sourceId);
      return task && ownedBy(userId)(task) ? taskDraft(task) : null;
    }
    if (kind === 'note') {
      const note = await this.notes
        .findOne({ _id: { $eq: sourceId }, userId: { $eq: userId }, deletedAt: null, isPrivate: false })
        .lean<Note>();
      return note && noteDraft(note);
    }
    const item = await this.dumps.findOne({ _id: { $eq: sourceId }, userId: { $eq: userId } }).lean();
    return item && dumpDraft(item);
  }

  private async sources(userId: string): Promise<MemoryDraft[]> {
    const [tasks, dumps, notes] = await Promise.all([
      this.tasks.find({ concluded: true }),
      this.dumps.find({ userId: { $eq: userId } }).lean(),
      this.notes.find({ userId: { $eq: userId }, deletedAt: null, isPrivate: false }).lean<Note[]>(),
    ]);
    return [
      ...tasks.filter(ownedBy(userId)).map(taskDraft),
      ...dumps.map(dumpDraft),
      ...notes.map(noteDraft),
    ].filter((draft) => draft !== null);
  }

  private async estimate(userId: string): Promise<{ texts: number; usd: number }> {
    const drafts = await this.sources(userId);
    const inputTokens = drafts.reduce((sum, draft) => sum + estimateTokens(documentInput(draft)), 0);
    return { texts: drafts.length, usd: costOf({ model: MEMORY_MODEL.model, inputTokens }) };
  }

  /** Grava só o que é novo ou mudou. Texto diferente perde o vetor e volta para o preparo. */
  private async save(userId: string, drafts: readonly MemoryDraft[]): Promise<boolean> {
    let changed = false;
    for (let i = 0; i < drafts.length; i += WRITE_BATCH) {
      const batch = drafts.slice(i, i + WRITE_BATCH);
      const known = await this.items
        .find({ userId: { $eq: userId }, sourceId: { $in: batch.map(({ sourceId }) => sourceId) } })
        .select('kind sourceId hash projectId at')
        .lean();
      const byKey = new Map(known.map((row) => [`${row.kind}:${row.sourceId}`, row]));
      const operations = batch.flatMap((draft) => {
        const { kind, sourceId, ...fields } = draft;
        const hash = hashOf(draft);
        const old = byKey.get(`${kind}:${sourceId}`);
        const sameText = old?.hash === hash;
        if (sameText && old.projectId === draft.projectId && +old.at === +draft.at) return [];
        const stale = sameText ? {} : { vector: null, version: null, failedAt: null };
        return [
          {
            updateOne: {
              filter: { userId, kind, sourceId },
              update: { $set: { ...fields, hash, ...stale } },
              upsert: true,
            },
          },
        ];
      });
      if (!operations.length) continue;
      await this.items.bulkWrite(operations, { ordered: false });
      changed = true;
      // apagada no meio da gravação: nada do que entrou depois pode ficar
      const state = await this.states.findOne({ userId: { $eq: userId } }).lean();
      if (state?.erasedAt) {
        await this.items.deleteMany({ userId: { $eq: userId } });
        return false;
      }
    }
    return changed;
  }

  private queueSync(userId: string): Promise<void> {
    return this.queue.add(SYNC_JOB, `${userId}:${Date.now()}`, { userId });
  }

  /** Tudo o que muda no mesmo minuto vira um trabalho só, que roda quando o minuto acaba. */
  private queuePrepare(userId: string, wait: number = MINUTE_MS): Promise<void> {
    if (!wait) return this.queue.add(PREPARE_JOB, `${userId}:mais:${Date.now()}`, { userId });
    const slot = Math.floor(Date.now() / wait) + 1;
    return this.queue.add(PREPARE_JOB, `${userId}:${slot}`, { userId }, new Date(slot * wait));
  }
}

/** Tarefa antiga, sem dono gravado, é do usuário padrão. */
const ownedBy =
  (userId: string) =>
  (task: { userId?: string }): boolean =>
    userIdOr(task.userId) === userId;

/** Com `lean`, o banco devolve o tipo binário dele em volta dos bytes. */
const bytesOf = (value: Row['vector']): Uint8Array => {
  if (!value) return new Uint8Array();
  return Buffer.isBuffer(value) ? value : new Uint8Array((value as { buffer: Uint8Array }).buffer);
};
