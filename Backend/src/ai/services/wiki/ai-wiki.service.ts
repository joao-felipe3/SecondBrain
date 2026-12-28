import { Injectable, Logger, OnModuleInit, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as fs from 'fs';
import * as path from 'path';
import { WikiQueryDto, WikiQueryResponseDto, WikiSourceDto } from '../../dto/wiki-query.dto';
import { GeminiExecutorService } from '../core/gemini-executor.service';
import { buildPrompt } from '../../registry/prompt-registry';

interface AdrDocument {
  path: string;
  content: string;
  terms: string[];
  termFrequencies: Map<string, number>;
}

interface ScoredAdrDocument {
  document: AdrDocument;
  score: number;
}

/** Modelo da resposta quando GEMINI_FALLBACK_MODEL não está definido (o mais barato) */
const DEFAULT_ANSWER_MODEL = 'gemini-2.5-flash-lite';
const MAX_SOURCE_SNIPPET_LENGTH = 2_000;
const SEARCH_STOP_WORDS = new Set([
  'a',
  'as',
  'ao',
  'aos',
  'com',
  'como',
  'da',
  'das',
  'de',
  'do',
  'dos',
  'e',
  'em',
  'entre',
  'na',
  'nas',
  'no',
  'nos',
  'o',
  'os',
  'ou',
  'para',
  'por',
  'que',
  'se',
  'sem',
  'sobre',
  'um',
  'uma',
  'the',
  'and',
  'for',
  'from',
  'how',
  'what',
  'when',
  'where',
  'which',
  'who',
  'with',
]);

@Injectable()
export class AiWikiService implements OnModuleInit {
  private readonly logger = new Logger(AiWikiService.name);
  private documents: AdrDocument[] = [];

  /**
   * O wiki usa o executor de sempre (Fase 7, Onda D): antes tinha cliente e prompt próprios, sem as novas tentativas
   * de quota nem o registro. Sem chave de API o executor não existe e o wiki responde só com a busca local.
   */
  constructor(
    private readonly configService: ConfigService,
    @Optional() private readonly executor?: GeminiExecutorService,
  ) {}

  /** Há IA para usar (chave configurada)? */
  private get aiAvailable(): boolean {
    const apiKey =
      this.configService.get<string>('GEMINI_API_KEY') ||
      this.configService.get<string>('GOOGLE_API_KEY');
    return Boolean(this.executor && apiKey);
  }

  onModuleInit() {
    this.loadAdrDocuments();
  }

  public loadAdrDocuments(): void {
    const adrDirectory = this.resolveAdrDirectory();
    const files = fs
      .readdirSync(adrDirectory, { withFileTypes: true })
      .filter((entry) => entry.isFile() && /^\d{3}-.+\.md$/i.test(entry.name))
      .sort((a, b) => a.name.localeCompare(b.name));

    this.documents = files.map((file) => {
      const content = fs.readFileSync(path.join(adrDirectory, file.name), 'utf8').trim();
      const terms = this.tokenize(content).filter((term) => !SEARCH_STOP_WORDS.has(term));
      const termFrequencies = new Map<string, number>();

      for (const term of terms) {
        termFrequencies.set(term, (termFrequencies.get(term) ?? 0) + 1);
      }

      return {
        path: path.posix.join('Project', 'adr', file.name),
        content,
        terms,
        termFrequencies,
      };
    });

    if (this.documents.length === 0) {
      throw new Error(`Nenhuma ADR Markdown encontrada em ${adrDirectory}.`);
    }

    this.logger.log(`${this.documents.length} ADRs carregadas de ${adrDirectory}.`);
  }

  private resolveAdrDirectory(): string {
    const candidates = [
      path.resolve(process.cwd(), 'Project', 'adr'),
      path.resolve(process.cwd(), '..', 'Project', 'adr'),
    ];
    const adrDirectory = candidates.find(
      (candidate) => fs.existsSync(candidate) && fs.statSync(candidate).isDirectory(),
    );

    if (!adrDirectory) {
      throw new Error(
        `Diretório Project/adr não encontrado. Caminhos verificados: ${candidates.join(', ')}`,
      );
    }

    return adrDirectory;
  }

  private tokenize(text: string): string[] {
    const normalized = text.replace(/([a-z0-9])([A-Z])/g, '$1 $2').normalize('NFD');
    return (
      normalized
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .match(/[a-z0-9]{2,}/g) ?? []
    );
  }

  private rankDocuments(query: string): ScoredAdrDocument[] {
    const queryTerms = [...new Set(this.tokenize(query).filter((term) => !SEARCH_STOP_WORDS.has(term)))];
    if (queryTerms.length === 0) return [];

    const documentCount = this.documents.length;
    const averageLength =
      this.documents.reduce((total, document) => total + document.terms.length, 0) / documentCount || 1;
    const documentFrequencies = new Map(
      queryTerms.map((term) => [
        term,
        this.documents.filter((document) => document.termFrequencies.has(term)).length,
      ]),
    );
    const scored = this.documents.map((document) => {
      let score = 0;
      for (const term of queryTerms) {
        const termFrequency = document.termFrequencies.get(term) ?? 0;
        if (termFrequency === 0) continue;

        const documentFrequency = documentFrequencies.get(term) ?? 0;
        const inverseDocumentFrequency = Math.log(
          1 + (documentCount - documentFrequency + 0.5) / (documentFrequency + 0.5),
        );
        const lengthNormalization = 1.5 * (1 - 0.75 + 0.75 * (document.terms.length / averageLength));
        score +=
          (inverseDocumentFrequency * termFrequency * 2.5) / (termFrequency + lengthNormalization);
      }
      return { document, score };
    });

    const matches = scored.filter((item) => item.score > 0);
    const highestScore = Math.max(...matches.map((item) => item.score), 0);
    return matches
      .sort((a, b) => b.score - a.score || a.document.path.localeCompare(b.document.path))
      .map((item) => ({ ...item, score: item.score / highestScore }));
  }

  private createSources(query: string, topK: number): WikiSourceDto[] {
    return this.rankDocuments(query)
      .slice(0, topK)
      .map(({ document, score }) => ({
        path: document.path,
        score: Math.round(score * 1_000) / 1_000,
        snippet: document.content.slice(0, MAX_SOURCE_SNIPPET_LENGTH),
      }));
  }

  private offlineAnswer(sources: WikiSourceDto[]): string {
    const paths = sources.map((source) => source.path).join(', ');
    return `[Modo offline] Encontrei ${sources.length} ADRs relevantes. Fontes: ${paths}.`;
  }

  async queryWiki(dto: WikiQueryDto): Promise<WikiQueryResponseDto> {
    const topK = dto.topK ?? 5;
    const query = dto.query.trim();
    const sources = this.createSources(query, topK);

    if (sources.length === 0) {
      return {
        answer: 'Nenhuma ADR relevante foi encontrada para essa consulta.',
        sources,
      };
    }

    const contextSnippet = sources
      .map((s) => `[Fonte: ${s.path} (Score: ${s.score})]\n${s.snippet}`)
      .join('\n\n');

    let answer = '';
    if (this.aiAvailable) {
      const name = this.configService.get<string>('GEMINI_FALLBACK_MODEL') || DEFAULT_ANSWER_MODEL;
      try {
        const prompt = buildPrompt('wiki.answer', { contextSnippet, query });
        answer = await this.executor!.generateContent(prompt, { model: name, promptId: 'wiki.answer' });
      } catch (err) {
        this.logger.warn(`Resposta do wiki falhou (${name}): ${String(err)}`);
        answer = `[Falha na síntese por IA] ${this.offlineAnswer(sources)}`;
      }
    } else {
      answer = this.offlineAnswer(sources);
    }

    return { answer, sources };
  }
}
