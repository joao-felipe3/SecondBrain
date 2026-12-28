import { BadRequestException, HttpException, HttpStatus, Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { ContextWindowManager, shortenText } from '../../ai/context/context-window';
import { sanitizeAiText } from '../../ai/guardrails/sanitize-output';
import { AiOutputInvalidError, generateValidated } from '../../ai/guardrails/validated-generation';
import { buildProjectChatPrompt, buildProjectChatWebPrompt } from '../../ai/prompts';
import { GeminiExecutorService } from '../../ai/services/core/gemini-executor.service';
import { MemoryService, type MemoryHit } from '../../memory/memory.service';
import { ProjectRepository } from '../repositories/project.repository';
import { ProjectChatMessage, ProjectChatMessageDocument } from '../schemas/project-chat-message.schema';
import { RiskResponseService } from '../services/execution/risk-response.service';
import {
  MaterialSnippet,
  ProjectMaterialsService,
} from '../services/materials/project-materials.service';
import { MethodResearchService } from '../services/review/method-research.service';
import { PaceService } from '../services/strategy/pace.service';
import { WBSService } from '../services/wbs/core/wbs.service';
import { LinkedContextService } from './linked-context.service';
import type { LinkedItem } from './linked-context.util';
import { describeProject } from './project-context.util';

export const MAX_CHAT_PER_DAY = 30;
/** a busca na web custa mais: tem um teto próprio, dentro do total */
export const MAX_CHAT_WEB_PER_DAY = 5;
const SNIPPETS = 4;
const SNIPPET_CHARS = 3200;
const SHOWN = 40;
const REMEMBERED = 8;
const BASIS = ['projeto', 'materiais', 'geral'];

export interface ChatMessage {
  question: string;
  answer: string;
  web: boolean;
  basis: string[];
  sources: { material: string; page: number }[];
  memories: { kind: MemoryHit['kind']; title: string; at: Date }[];
  linked: Pick<LinkedItem, 'kind' | 'title' | 'why'>[];
  links: { title: string; url: string }[];
  createdAt?: Date;
}

export interface ChatLimits {
  left: number;
  webLeft: number;
}

type Reply = Pick<ChatMessage, 'answer' | 'basis' | 'sources' | 'memories' | 'linked' | 'links'>;

const MEMORY_KIND_LABELS: Record<MemoryHit['kind'], string> = {
  task: 'Tarefa concluída',
  dump: 'Anotação',
  note: 'Nota',
};

/** Uma lembrança para o prompt. O marcador de fim do bloco não pode vir de dentro do texto. */
const describeMemory = ({ kind, title, text, at, project }: MemoryHit): string => {
  const what = MEMORY_KIND_LABELS[kind];
  const where = project ? `, no projeto "${project}"` : '';
  const body = kind === 'dump' ? text : text && text !== title ? `${title}\n${text}` : title;
  return `${what} em ${at.toISOString().slice(0, 10)}${where}:\n${body}`.trim().replace(/>>>|<<</g, '');
};

/** Os itens que a IA disse ter usado, pelo número. O que não existe ou se repete fica de fora. */
const chosen = <T>(items: readonly T[], numbers: readonly number[] = []): T[] =>
  [...new Set(numbers)].flatMap((n) => items[n - 1] ?? []);

/**
 * Conversa sobre o projeto. Cada mensagem é uma chamada de IA que recebe o estado do projeto, trechos dos materiais e
 * as últimas trocas. Só conversa: nada do projeto é alterado.
 */
@Injectable()
export class ProjectChatService {
  private readonly logger = new Logger(ProjectChatService.name);

  constructor(
    private readonly projects: ProjectRepository,
    private readonly wbs: WBSService,
    private readonly pace: PaceService,
    private readonly risks: RiskResponseService,
    private readonly research: MethodResearchService,
    private readonly materials: ProjectMaterialsService,
    private readonly executor: GeminiExecutorService,
    private readonly memory: MemoryService,
    private readonly linkedContext: LinkedContextService,
    @InjectModel(ProjectChatMessage.name)
    private readonly messages: Model<ProjectChatMessageDocument>,
  ) {}

  /** As últimas trocas, da mais antiga para a mais nova, e o que resta hoje. Não gasta IA. */
  async history(userId: string, projectId: string, now = new Date()) {
    const [messages, limits, memory] = await Promise.all([
      this.recent(projectId, SHOWN),
      this.limits(projectId, now),
      this.memory.isOn(userId),
    ]);
    return { messages, ...limits, memory };
  }

  async send(userId: string, projectId: string, question: string, web = false, now = new Date()) {
    const limits = await this.limits(projectId, now);
    if (limits.left <= 0) {
      throw new HttpException(
        `Limite de ${MAX_CHAT_PER_DAY} mensagens por dia neste projeto. Tente amanhã.`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    if (web && limits.webLeft <= 0) {
      throw new HttpException(
        `Limite de ${MAX_CHAT_WEB_PER_DAY} pesquisas na web por dia na conversa. Pergunte sem a web.`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const text = question.trim();
    const [context, snippets, memories, linked, past] = await Promise.all([
      this.context(projectId),
      this.snippetsFor(projectId, text),
      // a pergunta com web vira pesquisa no Google: o que a pessoa anotou e os outros projetos não vão junto
      web ? [] : this.optional('a memória', this.memory.search(userId, text, { projectId })),
      web
        ? ([] as LinkedItem[])
        : this.optional('as ligações', this.linkedContext.forQuestion(userId, projectId, text, now)),
      this.recent(projectId, REMEMBERED),
    ]);
    const { prompt } = await ContextWindowManager.fitHistory({
      promptId: web ? 'projects.chat-web' : 'projects.chat',
      history: (web ? past.filter((m) => !m.memories.length && !m.linked.length) : past).map(
        (m) => `Pessoa: ${m.question}\nVocê: ${m.answer}`,
      ),
      build: (history) =>
        (web ? buildProjectChatWebPrompt : buildProjectChatPrompt)({
          context,
          snippets: snippets.map((s) => s.text.slice(0, SNIPPET_CHARS)),
          memories: memories.map(describeMemory),
          linked: linked.map((item) => item.text),
          history,
          question: text,
          today: now.toISOString().slice(0, 10),
        }),
      shorten: shortenText,
    });

    const reply = web
      ? await this.askWeb(prompt)
      : await this.askModel(prompt, snippets, memories, linked);
    const message = { question: text, web, ...reply };
    await this.messages.create({ projectId: new Types.ObjectId(projectId), ...message });
    const left = limits.left - 1;
    return {
      message: { ...message, createdAt: now },
      left,
      webLeft: Math.min(limits.webLeft - (web ? 1 : 0), left),
    };
  }

  private async askModel(
    prompt: string,
    snippets: MaterialSnippet[],
    memories: MemoryHit[],
    linked: LinkedItem[],
  ): Promise<Reply> {
    let result: {
      answer: string;
      basis?: string[];
      used?: number[];
      remembered?: number[];
      linked?: number[];
    };
    try {
      result = await generateValidated(this.executor, 'projects.chat', prompt, {
        responseMimeType: 'application/json',
        maxOutputTokens: 4096,
        temperature: 0.4,
      });
    } catch (error) {
      if (!(error instanceof AiOutputInvalidError)) throw error;
      this.logger.warn(`Resposta fora do formato: ${error.issues}`);
      throw new BadRequestException('A IA não respondeu direito. Tente de novo.');
    }
    // as fontes são as dos trechos que o servidor enviou, nunca nomes escritos pelo modelo
    const seen = new Set<string>();
    const sources = (result.used ?? []).flatMap((n) => {
      const snippet = snippets[n - 1];
      const key = snippet && `${snippet.materialId}:${snippet.page}`;
      if (!snippet || !key || seen.has(key)) return [];
      seen.add(key);
      return [{ material: snippet.materialName, page: snippet.page }];
    });
    const basis = [...new Set(result.basis ?? [])].filter((b) => BASIS.includes(b));
    const remembered = chosen(memories, result.remembered).map(({ kind, title, at }) => ({
      kind,
      title,
      at,
    }));
    const related = chosen(linked, result.linked).map(({ kind, title, why }) => ({ kind, title, why }));
    if (remembered.length) basis.push('memoria');
    if (related.length) basis.push('ligacoes');
    return {
      answer: result.answer.trim(),
      basis,
      sources,
      memories: remembered,
      linked: related,
      links: [],
    };
  }

  private async askWeb(prompt: string): Promise<Reply> {
    const found = await this.executor.searchGrounded(prompt, { promptId: 'projects.chat-web' });
    const answer = sanitizeAiText(found.text).trim();
    if (!answer) throw new BadRequestException('A pesquisa não devolveu nada. Tente de novo.');
    return { answer, basis: ['web'], sources: [], memories: [], linked: [], links: found.sources };
  }

  /** Ajuda, mas não é preciso disto para responder. */
  private async optional<T>(what: string, reading: Promise<T[]>): Promise<T[]> {
    try {
      return await reading;
    } catch (error) {
      this.logger.warn(`Conversa sem ${what}: ${error instanceof Error ? error.message : ''}`);
      return [];
    }
  }

  /** O que der para ler do projeto: uma parte que falhe não impede a conversa. */
  private async context(projectId: string): Promise<string> {
    const project = await this.projects.findById(projectId);
    const [tree, pace, risks, research] = await Promise.allSettled([
      this.wbs.getWBS(projectId),
      this.pace.getOverview(projectId),
      this.risks.board(projectId),
      this.research.saved(projectId),
    ]);
    const value = <T>(r: PromiseSettledResult<T>) => (r.status === 'fulfilled' ? r.value : null);
    return describeProject({
      name: project?.name ?? '',
      description: project?.description,
      smart: project?.smartObjective,
      tree: value(tree),
      forecast: value(pace)?.forecast,
      risks: value(risks),
      research: value(research),
    });
  }

  /** Os trechos que casam com a pergunta primeiro; as vagas que sobram vão para uma amostra dos arquivos. */
  private async snippetsFor(projectId: string, question: string) {
    const matched = await this.materials.retrieve(projectId, question, SNIPPETS);
    if (matched.length >= SNIPPETS) return matched;
    const key = (s: MaterialSnippet) => `${s.materialId}:${s.page}:${s.text}`;
    const have = new Set(matched.map(key));
    const extra = (await this.materials.sample(projectId, SNIPPETS)).filter((s) => !have.has(key(s)));
    return [...matched, ...extra].slice(0, SNIPPETS);
  }

  private async recent(projectId: string, limit: number): Promise<ChatMessage[]> {
    const docs = await this.messages
      .find({ projectId: new Types.ObjectId(projectId) })
      .sort({ createdAt: -1 })
      .limit(limit)
      .lean();
    return docs.reverse().map((d) => ({
      question: d.question,
      answer: d.answer,
      web: Boolean(d.web),
      basis: d.basis ?? [],
      sources: d.sources ?? [],
      memories: d.memories ?? [],
      linked: d.linked ?? [],
      links: d.links ?? [],
      createdAt: (d as { createdAt?: Date }).createdAt,
    }));
  }

  private async limits(projectId: string, now: Date): Promise<ChatLimits> {
    const today = {
      projectId: new Types.ObjectId(projectId),
      createdAt: { $gte: new Date(`${now.toISOString().slice(0, 10)}T00:00:00.000Z`) },
    };
    const [all, web] = await Promise.all([
      this.messages.countDocuments(today),
      this.messages.countDocuments({ ...today, web: true }),
    ]);
    const left = Math.max(0, MAX_CHAT_PER_DAY - all);
    return { left, webLeft: Math.min(left, Math.max(0, MAX_CHAT_WEB_PER_DAY - web)) };
  }
}
