import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import {
  LinkSuggestAiService,
  type LinkSuggestUnavailableReason,
} from '../../ai/services/tasks/link-suggest-ai.service';
import { CharacterService } from '../../gamification/services/character.service';
import { localDayKey } from '../../gamification/rules/game-days.util';
import { ProjectRepository } from '../../projects/repositories/project.repository';
import { RoutineService } from '../../routine/routine.service';
import type { TaskRecord } from '../../tasks/domain/task.types';
import { TaskRepository } from '../../tasks/repositories/task.repository';
import { MAX_LINKS_PER_TASK, normalizeLinkValue, sitesInText, type LinkKind } from '../rules/link.util';
import { TaskLink } from '../schemas/task-link.schema';

export interface LinkTarget {
  kind: LinkKind;
  value: string;
  branch: string;
  label: string | null;
}

export interface LinkView extends LinkTarget {
  id: string;
}

/** Vínculo proposto: só vira vínculo quando a pessoa toca em adicionar. */
export interface LinkSuggestion extends LinkTarget {
  reason: string;
}

export interface TaskLinksView {
  links: LinkView[];
  suggestions: LinkSuggestion[];
}

export type LinkSuggestResult =
  | { available: true; suggestions: LinkSuggestion[] }
  | { available: false; reason: LinkSuggestUnavailableReason | 'no-candidates' };

const MAX_SUGGESTIONS = 5;
const MAX_AI_CANDIDATES = 30;

const keyOf = (link: Pick<LinkTarget, 'kind' | 'value' | 'branch'>) =>
  `${link.kind}:${link.value}:${link.branch}`;

const toView = (row: TaskLink): LinkView => ({
  id: String(row._id),
  kind: row.kind,
  value: row.value,
  branch: row.branch ?? '',
  label: row.label ?? null,
});

/** Onde o trabalho de cada tarefa acontece (Fase 15A, item 1). As fontes de progresso leem daqui. */
@Injectable()
export class TaskLinksService {
  constructor(
    @InjectModel(TaskLink.name) private readonly model: Model<TaskLink>,
    private readonly tasks: TaskRepository,
    private readonly projects: ProjectRepository,
    private readonly routine: RoutineService,
    private readonly character: CharacterService,
    private readonly ai: LinkSuggestAiService,
  ) {}

  async view(userId: string, taskId: string): Promise<TaskLinksView> {
    const task = await this.taskOf(taskId);
    const links = await this.linksOf(userId, taskId);
    const known = new Set(links.map(keyOf));
    const suggestions = (await this.nearby(userId, task)).filter((s) => !known.has(keyOf(s)));
    return { links, suggestions: suggestions.slice(0, MAX_SUGGESTIONS) };
  }

  async add(
    userId: string,
    taskId: string,
    input: { kind: LinkKind; value: string; branch?: string },
  ): Promise<LinkView> {
    await this.taskOf(taskId);
    const value = normalizeLinkValue(input.kind, input.value);
    if (!value) throw new BadRequestException(INVALID_VALUE[input.kind]);
    let label: string | null = null;
    if (input.kind === 'event') {
      const block = (await this.routine.list(userId)).find((b) => b.id === value);
      if (!block) throw new BadRequestException(INVALID_VALUE.event);
      label = block.name;
    }
    const links = await this.linksOf(userId, taskId);
    const branch = input.kind === 'repo' ? (input.branch ?? '').trim() : '';
    const existing = links.find((link) => keyOf(link) === keyOf({ kind: input.kind, value, branch }));
    if (existing) return existing;
    if (links.length >= MAX_LINKS_PER_TASK) {
      throw new ConflictException(`Uma tarefa aceita até ${MAX_LINKS_PER_TASK} vínculos.`);
    }
    // `$eq`: o que veio do pedido é sempre um valor, nunca um operador do Mongo
    const filter = {
      userId: { $eq: userId },
      taskId: { $eq: taskId },
      kind: { $eq: input.kind },
      value: { $eq: value },
      branch: { $eq: branch },
    };
    // a branch vai aqui também: com `$eq`, o Mongoose poria o valor padrão no lugar dela
    const row = await this.model.findOneAndUpdate(
      filter,
      { $setOnInsert: { label, branch } },
      { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true },
    );
    return toView(row);
  }

  /** As tarefas vinculadas a um repositório (`dono/nome` em minúsculas), com a branch de cada vínculo. */
  async toRepo(userId: string, repo: string): Promise<Array<{ taskId: string; branch: string }>> {
    const rows = await this.model.find({ userId, kind: 'repo', value: repo }).sort({ _id: 1 }).lean();
    return rows.map((row) => ({ taskId: row.taskId, branch: row.branch ?? '' }));
  }

  /** Todos os vínculos da pessoa destes tipos, do mais antigo ao mais novo. */
  async ofKinds<K extends LinkKind>(
    userId: string,
    kinds: readonly K[],
  ): Promise<Array<{ taskId: string; kind: K; value: string; createdAt: Date }>> {
    const rows = await this.model
      .find({ userId, kind: { $in: kinds } })
      .sort({ _id: 1 })
      .lean();
    return rows.map((row) => ({
      taskId: row.taskId,
      kind: row.kind as K,
      value: row.value,
      createdAt: row.createdAt,
    }));
  }

  async remove(userId: string, id: string): Promise<{ removed: true }> {
    const { deletedCount } = await this.model.deleteOne({ _id: id, userId });
    if (!deletedCount) throw new NotFoundException('Vínculo não encontrado.');
    return { removed: true };
  }

  /** A IA escolhe entre alvos que já existem no app: nunca inventa um endereço. */
  async suggestWithAi(
    userId: string,
    taskId: string,
    now: Date = new Date(),
  ): Promise<LinkSuggestResult> {
    const task = await this.taskOf(taskId);
    const [links, nearby, blocks, project] = await Promise.all([
      this.linksOf(userId, taskId),
      this.nearby(userId, task),
      this.routine.list(userId),
      task.project ? this.projects.findById(task.project) : null,
    ]);
    const known = new Set(links.map(keyOf));
    const candidates: LinkTarget[] = [
      ...nearby,
      ...blocks
        .filter((block) => block.kind !== 'sleep' && block.kind !== 'meal')
        .map((block) => ({
          kind: 'event' as const,
          value: block.id,
          branch: '',
          label: block.name,
        })),
    ]
      .filter((candidate) => !known.has(keyOf(candidate)))
      .slice(0, MAX_AI_CANDIDATES);
    if (!candidates.length) return { available: false, reason: 'no-candidates' };

    const today = localDayKey(now, await this.character.tzOf(userId));
    const result = await this.ai.suggest(userId, today, {
      name: task.name,
      description: task.description,
      project: project?.name,
      candidates: candidates.map((c) => ({ kind: c.kind, text: c.label ?? c.value })),
    });
    if (!result.available) return result;
    return {
      available: true,
      suggestions: result.picks.map(({ index, reason }) => ({ ...candidates[index], reason })),
    };
  }

  private async taskOf(taskId: string): Promise<TaskRecord> {
    const task = await this.tasks.findById(taskId);
    if (!task) throw new NotFoundException('Tarefa não encontrada.');
    return task;
  }

  private async linksOf(userId: string, taskId: string): Promise<LinkView[]> {
    return (await this.model.find({ userId, taskId }).sort({ _id: 1 })).map(toView);
  }

  /** Alvos prováveis sem IA: o repositório do projeto, sites citados na tarefa e vínculos das tarefas irmãs. */
  private async nearby(userId: string, task: TaskRecord): Promise<LinkSuggestion[]> {
    const found = new Map<string, LinkSuggestion>();
    const offer = (target: LinkTarget, reason: string) => {
      const key = keyOf(target);
      if (!found.has(key)) found.set(key, { ...target, reason });
    };
    for (const value of sitesInText(task.description)) {
      offer({ kind: 'site', value, branch: '', label: null }, 'Citado na descrição da tarefa');
    }
    if (!task.project) return [...found.values()];

    const [project, siblings] = await Promise.all([
      this.projects.findById(task.project),
      this.tasks.find({ projectId: task.project }, { sort: [['statusUpdatedAt', -1]], limit: 100 }),
    ]);
    const repo = project?.githubRepo ? normalizeLinkValue('repo', project.githubRepo) : null;
    if (repo) offer({ kind: 'repo', value: repo, branch: '', label: null }, 'Repositório do projeto');
    const rows = await this.model
      .find({ userId, taskId: { $in: siblings.map((t) => t.id).filter((id) => id !== task.id) } })
      .sort({ _id: -1 })
      .limit(50);
    // a branch é de uma tarefa só
    for (const row of rows.map(toView)) {
      offer(
        { kind: row.kind, value: row.value, branch: '', label: row.label },
        'Usado em outra tarefa do projeto',
      );
    }
    return [...found.values()];
  }
}

const INVALID_VALUE: Record<LinkKind, string> = {
  repo: 'Informe o repositório como dono/nome ou o endereço dele no GitHub.',
  app: 'Informe o programa, como blender.exe. Para um navegador, vincule o site.',
  folder: 'Informe o caminho completo da pasta.',
  document: 'Informe o caminho ou o endereço do documento.',
  event: 'Escolha um bloco da sua rotina.',
  site: 'Informe um site, como exemplo.com.',
};
