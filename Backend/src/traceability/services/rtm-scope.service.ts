import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Requirement as RequirementSchema, RequirementDocument } from '../schemas/requirement.schema';
import { WBSNodeDocument } from '../../projects/schemas/wbs-node.schema';
import { GeminiService } from '../../ai/services/core/gemini.service';
import { buildOrphanLinkPrompt, buildScopeCreatePrompt, buildScopeLinkPrompt } from '../../ai/prompts';
import { RTMValidationService } from './rtm-validation.service';
import { keepValidItems } from '../../ai/guardrails/validated-generation';
import { normalizeKind, parseJsonArray, type JourneyRecord } from './utils/rtm.utils';
import { asText, type ScopePackage } from './utils/rtm-scope.util';

const KIND_LABEL: Record<string, string> = {
  objective: 'objetivo',
  habit: 'hábito',
  stage: 'etapa',
  action: 'ação',
};
/** Itens por chamada à IA (a lista de pacotes vai inteira em cada lote) */
const LINK_BATCH = 30;
const MAX_LINKS_PER_ITEM = 3;

/** O que se lê de um nó da WBS para criar um pacote ao lado dos que já existem. */
interface ScopeNode {
  _id: unknown;
  name: string;
  parentId?: string | Types.ObjectId | null;
  level?: number;
  order?: number;
}

export interface OrphanSuggestion {
  packageId: string;
  /** null = a IA não encontrou item que o pacote execute */
  itemId: string | null;
}

export interface ScopeLinkResult {
  success: boolean;
  linkedItems: number;
  createdPackages: number;
  message: string;
}

/**
 * Rastreabilidade de escopo com IA: vincula itens da jornada aos pacotes da WBS e, para os itens que
 * nenhum pacote contempla, cria pacotes novos na WBS (as ondas são replanejadas depois pelo usuário).
 * Não cria tarefas: elas só nascem no detalhamento das ondas.
 */
@Injectable()
export class RTMScopeService {
  private readonly logger = new Logger(RTMScopeService.name);

  constructor(
    @InjectModel(RequirementSchema.name)
    private readonly requirementModel: Model<RequirementDocument>,
    @InjectModel('WBSNode')
    private readonly wbsNodeModel: Model<WBSNodeDocument>,
    private readonly geminiService: GeminiService,
    private readonly validation: RTMValidationService,
  ) {}

  /** Vínculo manual: define os pacotes de um item. */
  async setPackages(requirementId: string, wbsNodeIds: string[]): Promise<boolean> {
    const ids = [...new Set((wbsNodeIds || []).map(String).filter(Boolean))];
    const result = await this.requirementModel.updateOne(
      { _id: requirementId },
      { $set: { wbsNodeIds: ids } },
    );
    return result.matchedCount > 0;
  }

  /** IA: vincula cada item da jornada aos pacotes da WBS que o executam (acrescenta, não remove). */
  async linkToWbs(projectId: string): Promise<ScopeLinkResult> {
    const packages = await this.validation.fetchPackages(projectId);
    if (packages.length === 0) {
      return this.result(
        false,
        0,
        0,
        'O projeto ainda não tem WBS. Gere a EAP antes de vincular a jornada.',
      );
    }
    const items = await this.requirementModel.find({ projectId }).lean();
    if (items.length === 0) {
      return this.result(false, 0, 0, 'Nenhum item da jornada para vincular.');
    }

    const known = new Set(packages.map((p) => p.id));
    let linked = 0;
    for (let i = 0; i < items.length; i += LINK_BATCH) {
      const batch = items.slice(i, i + LINK_BATCH);
      const response = await this.ask(
        'traceability.scope-link',
        buildScopeLinkPrompt(this.describeItems(batch), this.describePackages(packages)),
      );
      for (const entry of keepValidItems('traceability.scope-link', parseJsonArray(response) || [])) {
        const e = entry as { itemId?: unknown; packageIds?: unknown };
        const itemId = asText(e.itemId);
        const ids = (Array.isArray(e.packageIds) ? e.packageIds : [])
          .map(String)
          .filter((id) => known.has(id))
          .slice(0, MAX_LINKS_PER_ITEM);
        if (!itemId || ids.length === 0 || !batch.some((b) => String(b._id) === itemId)) continue;
        await this.requirementModel.updateOne(
          { _id: itemId, projectId },
          { $addToSet: { wbsNodeIds: { $each: ids } } },
        );
        linked += 1;
      }
    }

    const validation = await this.validation.validateRTM(projectId);
    return this.result(
      true,
      linked,
      0,
      `${linked} item(ns) vinculado(s) a pacotes da WBS. Escopo coberto: ${validation.coverage}%.`,
    );
  }

  /** IA: sugere o item de cada pacote órfão. Não grava nada: o usuário revisa e salva. */
  async suggestOrphanLinks(projectId: string, packageIds: string[]): Promise<OrphanSuggestion[]> {
    const wanted = new Set((packageIds || []).map(String));
    const packages = (await this.validation.fetchPackages(projectId)).filter((p) => wanted.has(p.id));
    const items = await this.requirementModel.find({ projectId }).lean();
    if (packages.length === 0 || items.length === 0) return [];
    return this.suggestForPackages(packages, items);
  }

  /** A mesma sugestão para pacotes que podem não estar salvos (o rascunho do agente). Não grava nada. */
  async suggestForPackages(
    packages: ScopePackage[],
    items: JourneyRecord[],
  ): Promise<OrphanSuggestion[]> {
    const itemIds = new Set(items.map((r) => String(r._id)));
    const chosen = new Map<string, string>();
    for (let i = 0; i < packages.length; i += LINK_BATCH) {
      const batch = packages.slice(i, i + LINK_BATCH);
      const response = await this.ask(
        'traceability.orphan-link',
        buildOrphanLinkPrompt(this.describePackages(batch), this.describeItems(items)),
      );
      for (const entry of keepValidItems('traceability.orphan-link', parseJsonArray(response) || [])) {
        const e = entry as { packageId?: unknown; itemId?: unknown };
        const packageId = asText(e.packageId);
        const itemId = asText(e.itemId);
        if (batch.some((p) => p.id === packageId) && itemIds.has(itemId)) {
          chosen.set(packageId, itemId);
        }
      }
    }
    return packages.map((p) => ({ packageId: p.id, itemId: chosen.get(p.id) ?? null }));
  }

  /** Grava os vínculos escolhidos pelo usuário (acrescenta o pacote ao item). */
  async linkPackages(
    projectId: string,
    links: Array<{ packageId: string; itemId: string }>,
  ): Promise<ScopeLinkResult> {
    const known = new Set((await this.validation.fetchPackages(projectId)).map((p) => p.id));
    const byItem = new Map<string, string[]>();
    for (const link of links || []) {
      const packageId = asText(link?.packageId);
      const itemId = asText(link?.itemId);
      if (!itemId || !known.has(packageId)) continue;
      byItem.set(itemId, [...(byItem.get(itemId) ?? []), packageId]);
    }

    let linked = 0;
    for (const [itemId, ids] of byItem) {
      const res = await this.requirementModel.updateOne(
        { _id: itemId, projectId },
        { $addToSet: { wbsNodeIds: { $each: ids } } },
      );
      if (res.matchedCount) linked += ids.length;
    }
    return this.result(
      linked > 0,
      linked,
      0,
      linked > 0 ? `${linked} pacote(s) vinculado(s) à jornada.` : 'Nenhum vínculo foi salvo.',
    );
  }

  /** IA: cria pacotes na WBS para os itens fora do escopo e vincula esses itens a eles. */
  async createMissingPackages(projectId: string): Promise<ScopeLinkResult> {
    const nodes = await this.wbsNodeModel.find({ projectId: String(projectId) }).lean();
    if (nodes.length === 0) {
      return this.result(false, 0, 0, 'O projeto ainda não tem WBS. Gere a EAP primeiro.');
    }
    const validation = await this.validation.validateRTM(projectId);
    const unscopedIds = new Set(validation.unmappedRequirements);
    if (unscopedIds.size === 0) {
      return this.result(true, 0, 0, 'Todos os itens da jornada já estão no escopo da WBS.');
    }

    const all: ScopeNode[] = nodes;
    const parentIds = new Set(all.filter((n) => n.parentId).map((n) => String(n.parentId)));
    // Entregas: nós com filhos (os pacotes novos entram como irmãos dos pacotes atuais)
    const deliverables = all.filter((n) => parentIds.has(String(n._id)));
    const parents = deliverables.length > 0 ? deliverables : all.filter((n) => !n.parentId);
    const packages = await this.validation.fetchPackages(projectId);
    const items = (await this.requirementModel.find({ projectId }).lean()).filter((r) =>
      unscopedIds.has(String(r._id)),
    );

    const response = await this.ask(
      'traceability.scope-create',
      buildScopeCreatePrompt(
        this.describeItems(items),
        parents.map((d) => `${String(d._id)} | ${d.name}`).join('\n'),
        packages.map((p) => `- ${p.path}`).join('\n') || '(nenhum)',
      ),
    );

    const parentById = new Map(parents.map((d) => [String(d._id), d]));
    const existingNames = new Set(packages.map((p) => p.name.trim().toLowerCase()));
    let created = 0;
    let linked = 0;
    for (const entry of keepValidItems('traceability.scope-create', parseJsonArray(response) || [])) {
      const e = entry as Record<string, unknown>;
      const parent = parentById.get(asText(e.deliverableId));
      const name = asText(e.name).trim();
      const itemIds = (Array.isArray(e.itemIds) ? e.itemIds : [])
        .map(String)
        .filter((id) => unscopedIds.has(id));
      if (!parent || !name || itemIds.length === 0 || existingNames.has(name.toLowerCase())) continue;

      const hours = Math.min(80, Math.max(8, Math.round(Number(e.estimatedHours) || 16)));
      const siblings = all.filter((n) => String(n.parentId || '') === String(parent._id));
      const order = siblings.reduce((max, n) => Math.max(max, Number(n.order) || 0), 0) + 1;
      const node = await this.wbsNodeModel.create({
        projectId: String(projectId),
        name,
        description: asText(e.description),
        level: (Number(parent.level) || 1) + 1,
        parentId: String(parent._id),
        estimatedHours: hours,
        order,
      });
      await this.addHoursToAncestors(String(parent._id), hours, all);
      existingNames.add(name.toLowerCase());
      created += 1;

      const res = await this.requirementModel.updateMany(
        { _id: { $in: itemIds }, projectId },
        { $addToSet: { wbsNodeIds: String(node._id) } },
      );
      linked += res.modifiedCount || 0;
      itemIds.forEach((id) => unscopedIds.delete(id));
    }

    this.logger.log(
      `[rtm-scope] projectId=${projectId} ${created} pacotes criados, ${linked} itens vinculados`,
    );
    return this.result(
      created > 0,
      linked,
      created,
      created > 0
        ? `${created} pacote(s) criado(s) na WBS para ${linked} item(ns). Replaneje as ondas para incluí-los no cronograma.`
        : 'A IA não propôs pacotes novos. Tente de novo ou vincule os itens manualmente.',
    );
  }

  // ===========================================================================

  private async ask(
    promptId: 'traceability.scope-link' | 'traceability.orphan-link' | 'traceability.scope-create',
    prompt: string,
  ): Promise<string> {
    return this.geminiService.generateContent(prompt, {
      promptId,
      responseMimeType: 'application/json',
      temperature: 0.2,
      maxOutputTokens: 8192,
    });
  }

  /** Mantém as horas das entregas = soma dos filhos ao inserir um pacote. */
  private async addHoursToAncestors(parentId: string, hours: number, nodes: ScopeNode[]): Promise<void> {
    const byId = new Map(nodes.map((n) => [String(n._id), n]));
    const seen = new Set<string>();
    let current = byId.get(parentId);
    while (current && !seen.has(String(current._id))) {
      seen.add(String(current._id));
      await this.wbsNodeModel.updateOne(
        { _id: String(current._id) },
        { $inc: { estimatedHours: hours } },
      );
      current = current.parentId ? byId.get(String(current.parentId)) : undefined;
    }
  }

  private describeItems(items: JourneyRecord[]): string {
    return items
      .map(
        (r) =>
          `${String(r._id)} | ${KIND_LABEL[normalizeKind(r.kind || r.type)] || 'ação'} | ${r.description}`,
      )
      .join('\n');
  }

  private describePackages(packages: ScopePackage[]): string {
    return packages.map((p) => `${p.id} | ${p.path} | ${p.estimatedHours}h`).join('\n');
  }

  private result(
    success: boolean,
    linkedItems: number,
    createdPackages: number,
    message: string,
  ): ScopeLinkResult {
    return { success, linkedItems, createdPackages, message };
  }
}
