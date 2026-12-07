import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { GeminiExecutorService } from '../../../ai/services/core/gemini-executor.service';
import { generateValidated } from '../../../ai/guardrails/validated-generation';
import { buildNormsChecklistPrompt } from '../../../ai/prompts';
import { TasksService } from '../../../tasks/tasks.service';
import { ProjectRepository } from '../../repositories/project.repository';
import { MethodResearchService } from './method-research.service';
import { PLAN_REVIEW_MODEL } from './plan-review.service';

export const MAX_NORMS_ITEMS = 15;

export interface NormsItem {
  item: string;
  detail?: string;
}

/** Itens do checklist limpos: texto aparado, sem repetido, no máximo `MAX_NORMS_ITEMS`. */
export function sanitizeNormsItems(raw: unknown): NormsItem[] {
  const seen = new Set<string>();
  const out: NormsItem[] = [];
  const entries: Array<{ item?: unknown; detail?: unknown } | null | undefined> = Array.isArray(raw)
    ? (raw as Array<{ item?: unknown; detail?: unknown } | null | undefined>)
    : [];
  for (const entry of entries) {
    const item = typeof entry?.item === 'string' ? entry.item.trim().slice(0, 200) : '';
    const key = item.toLowerCase();
    if (!item || seen.has(key)) continue;
    seen.add(key);
    const detail = typeof entry?.detail === 'string' ? entry.detail.trim().slice(0, 300) : '';
    out.push({ item, ...(detail ? { detail } : {}) });
    if (out.length >= MAX_NORMS_ITEMS) break;
  }
  return out;
}

/**
 * Requisitos legais e logísticos (visto, documentos, órgãos, custos): pesquisa na web e transforma em itens de
 * checklist que o usuário aprova antes de virarem uma tarefa do projeto. Nada é criado sem o aceite.
 */
@Injectable()
export class NormsChecklistService {
  private readonly logger = new Logger(NormsChecklistService.name);

  constructor(
    private readonly projects: ProjectRepository,
    private readonly research: MethodResearchService,
    private readonly executor: GeminiExecutorService,
    private readonly tasks: TasksService,
  ) {}

  async propose(projectId: string) {
    const project = await this.projects.findById(projectId);
    if (!project) throw new NotFoundException('Project not found');
    const found = await this.research.research(projectId, { kind: 'norms' });
    const output = await generateValidated(
      this.executor,
      'projects.norms-checklist',
      buildNormsChecklistPrompt({
        projectName: project.name,
        objective: project.smartObjective?.summary || project.description || '',
        research: found.method,
      }),
      {
        model: PLAN_REVIEW_MODEL,
        responseMimeType: 'application/json',
        maxOutputTokens: 2000,
        temperature: 0.2,
      },
    );
    const items = sanitizeNormsItems(output.items);
    this.logger.log(`[norms] projeto ${projectId}: ${items.length} item(ns) de checklist`);
    return { ...found, items };
  }

  /** Cria a tarefa com os itens que o usuário aceitou, citando as fontes da pesquisa na descrição. */
  async createTask(projectId: string, dto: { items: string[]; title?: string }) {
    const project = await this.projects.findById(projectId);
    if (!project) throw new NotFoundException('Project not found');
    const items = [
      ...new Set((dto.items ?? []).map((i) => String(i).trim().slice(0, 300)).filter(Boolean)),
    ].slice(0, MAX_NORMS_ITEMS);
    if (items.length === 0) throw new BadRequestException('Escolha ao menos um item para o checklist.');

    const latest = await this.research.latest(projectId, 'norms');
    const sources = (latest?.sources ?? []).filter((s) => /^https?:\/\//i.test(s.url)).slice(0, 6);
    const description = [
      'Requisitos legais e logísticos levantados por pesquisa na web. Confirme cada regra na fonte oficial antes de agir.',
      ...(sources.length ? ['Fontes:', ...sources.map((s) => `- ${s.title}: ${s.url}`)] : []),
    ].join('\n');

    const task = await this.tasks.create({
      name: (dto.title?.trim() || 'Requisitos legais e documentos').slice(0, 120),
      description,
      project: projectId,
      pomodorosPlanned: 1,
      priority: 2,
      checklist: items,
    });
    return { taskId: String(task._id), items: items.length };
  }
}
