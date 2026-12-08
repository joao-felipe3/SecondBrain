import { BadRequestException, HttpException, HttpStatus, Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { AiOutputInvalidError, generateValidated } from '../../../ai/guardrails/validated-generation';
import { buildMaterialQuestionPrompt } from '../../../ai/prompts';
import { GeminiExecutorService } from '../../../ai/services/core/gemini-executor.service';
import {
  ProjectMaterialQuestion,
  ProjectMaterialQuestionDocument,
} from '../../schemas/project-material-question.schema';
import { ProjectMaterialsService } from './project-materials.service';

export const MAX_QUESTIONS_PER_DAY = 20;
const SNIPPETS = 6;
// o trecho inteiro (ver chunker.util): cortar antes escondia do modelo a parte que casou com a busca
const SNIPPET_CHARS = 3200;
const HISTORY = 20;
export const NO_MATERIAL_ANSWER =
  'Este projeto ainda não tem nenhum arquivo com texto lido. Envie um material e pergunte de novo.';

export interface MaterialAnswer {
  question: string;
  answer: string;
  sources: { material: string; page: number }[];
  createdAt?: Date;
}

/**
 * Perguntas ao material: a busca por palavras (sem custo) escolhe os trechos e uma chamada de IA responde só com eles.
 * Se a busca acha pouco (outro idioma, sinônimos), completa com trechos espalhados pelos arquivos.
 * As fontes mostradas são as dos trechos que o servidor enviou, nunca nomes escritos pelo modelo.
 */
@Injectable()
export class MaterialQuestionService {
  private readonly logger = new Logger(MaterialQuestionService.name);

  constructor(
    private readonly materials: ProjectMaterialsService,
    private readonly executor: GeminiExecutorService,
    @InjectModel(ProjectMaterialQuestion.name)
    private readonly questions: Model<ProjectMaterialQuestionDocument>,
  ) {}

  async history(projectId: string): Promise<MaterialAnswer[]> {
    const docs = await this.questions
      .find({ projectId: new Types.ObjectId(projectId) })
      .sort({ createdAt: -1 })
      .limit(HISTORY)
      .lean();
    return docs.map((d) => ({
      question: d.question,
      answer: d.answer,
      sources: d.sources ?? [],
      createdAt: (d as { createdAt?: Date }).createdAt,
    }));
  }

  async ask(projectId: string, question: string, now = new Date()): Promise<MaterialAnswer> {
    const pid = new Types.ObjectId(projectId);
    const startOfDay = new Date(`${now.toISOString().slice(0, 10)}T00:00:00.000Z`);
    const today = await this.questions.countDocuments({
      projectId: pid,
      createdAt: { $gte: startOfDay },
    });
    if (today >= MAX_QUESTIONS_PER_DAY) {
      throw new HttpException(
        `Limite de ${MAX_QUESTIONS_PER_DAY} perguntas por dia neste projeto. Tente amanhã.`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const text = question.trim();
    const snippets = await this.snippetsFor(projectId, text);
    // sem arquivo lido não há o que perguntar à IA; não conta no limite
    if (snippets.length === 0) return { question: text, answer: NO_MATERIAL_ANSWER, sources: [] };

    const prompt = buildMaterialQuestionPrompt({
      question: text,
      snippets: snippets.map((s) => s.text.slice(0, SNIPPET_CHARS)),
    });
    let result: { answer: string; used?: number[] };
    try {
      result = await generateValidated(this.executor, 'projects.material-question', prompt, {
        responseMimeType: 'application/json',
        maxOutputTokens: 2048,
        temperature: 0.2,
      });
    } catch (error) {
      if (!(error instanceof AiOutputInvalidError)) throw error;
      this.logger.warn(`Resposta fora do formato: ${error.issues}`);
      throw new BadRequestException('A IA não respondeu direito. Tente perguntar de novo.');
    }

    const seen = new Set<string>();
    const sources = (result.used ?? []).flatMap((n) => {
      const snippet = snippets[n - 1];
      const key = snippet && `${snippet.materialId}:${snippet.page}`;
      if (!snippet || !key || seen.has(key)) return [];
      seen.add(key);
      return [{ material: snippet.materialName, page: snippet.page }];
    });
    const answer = { question: text, answer: result.answer.trim(), sources };
    await this.questions.create({ projectId: pid, ...answer });
    return { ...answer, createdAt: now };
  }

  /** Os que casam com a pergunta primeiro; as vagas que sobram vão para a amostra. */
  private async snippetsFor(projectId: string, question: string) {
    const matched = await this.materials.retrieve(projectId, question, SNIPPETS);
    if (matched.length >= SNIPPETS) return matched;
    const key = (s: (typeof matched)[number]) => `${s.materialId}:${s.page}:${s.text}`;
    const have = new Set(matched.map(key));
    const extra = (await this.materials.sample(projectId, SNIPPETS)).filter((s) => !have.has(key(s)));
    return [...matched, ...extra].slice(0, SNIPPETS);
  }
}
