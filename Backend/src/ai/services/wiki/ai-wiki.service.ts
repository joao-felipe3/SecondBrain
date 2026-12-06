import { Injectable, Logger, OnModuleInit, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as fs from 'fs';
import * as path from 'path';
import {
  GraphEdgeDto,
  GraphNodeDto,
  WikiQueryDto,
  WikiQueryResponseDto,
  WikiSourceDto,
} from '../../dto/wiki-query.dto';
import { GeminiExecutorService } from '../core/gemini-executor.service';
import { buildPrompt } from '../../registry/prompt-registry';

interface GraphNodeData {
  id: string;
  label: string;
  type: string;
  path: string;
  content: string;
}

interface GraphEdgeData {
  source: string;
  target: string;
  relationship: string;
}

interface VectorItemData {
  id: string;
  path: string;
  snippet: string;
  embedding: number[];
}

/** Modelo da resposta quando GEMINI_FALLBACK_MODEL não está definido (o mais barato) */
const DEFAULT_ANSWER_MODEL = 'gemini-2.5-flash-lite';
/** Modelo de embedding quando GEMINI_EMBEDDING_MODEL não está definido */
const DEFAULT_EMBEDDING_MODEL = 'gemini-embedding-001';
/** Tamanho do embedding calculado localmente (ver generateQueryEmbedding e index-wiki.ts) */
const LOCAL_EMBEDDING_DIM = 64;

@Injectable()
export class AiWikiService implements OnModuleInit {
  private readonly logger = new Logger(AiWikiService.name);
  private nodes: GraphNodeData[] = [];
  private edges: GraphEdgeData[] = [];
  private vectorItems: VectorItemData[] = [];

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
    this.loadData();
  }

  public loadData() {
    const dataDir = path.resolve(__dirname, '../../../ai/data');
    const graphPath = path.join(dataDir, 'knowledge-graph.json');
    const vectorPath = path.join(dataDir, 'vector-index.json');

    if (fs.existsSync(graphPath)) {
      try {
        const rawGraph = JSON.parse(fs.readFileSync(graphPath, 'utf8')) as Partial<{
          nodes: GraphNodeData[];
          edges: GraphEdgeData[];
        }>;
        this.nodes = rawGraph.nodes || [];
        this.edges = rawGraph.edges || [];
      } catch (err) {
        this.logger.warn(`Falha ao ler knowledge-graph.json: ${String(err)}`);
      }
    }

    if (fs.existsSync(vectorPath)) {
      try {
        const rawVector = JSON.parse(fs.readFileSync(vectorPath, 'utf8')) as VectorItemData[];
        this.vectorItems = Array.isArray(rawVector) ? rawVector : [];
      } catch (err) {
        this.logger.warn(`Falha ao ler vector-index.json: ${String(err)}`);
      }
    }

    this.logger.log(
      `Wiki data carregada: ${this.nodes.length} nós, ${this.edges.length} arestas, ${this.vectorItems.length} vetores.`,
    );
  }

  private computeCosineSimilarity(a: number[], b: number[]): number {
    if (!a || !b || a.length === 0 || b.length === 0) return 0;
    const minLen = Math.min(a.length, b.length);
    let dot = 0;
    let normA = 0;
    let normB = 0;
    for (let i = 0; i < minLen; i++) {
      dot += a[i] * b[i];
      normA += a[i] * a[i];
      normB += b[i] * b[i];
    }
    return dot / (Math.sqrt(normA) * Math.sqrt(normB) || 1);
  }

  private generateQueryEmbedding(query: string, dim = LOCAL_EMBEDDING_DIM): number[] {
    const embedding: number[] = new Array<number>(dim).fill(0);
    const clean = String(query || '')
      .slice(0, 1000)
      .toLowerCase()
      .replace(/[^a-z0-9]/g, ' ');
    const words = clean.split(/\s+/).filter(Boolean);
    const maxWords = Math.min(words.length, 100);

    for (let i = 0; i < maxWords; i++) {
      const word = words[i];
      const maxChars = Math.min(word.length, 50);
      for (let j = 0; j < maxChars; j++) {
        const charCode = word.charCodeAt(j);
        const idx = (charCode * (j + 1) + i) % dim;
        embedding[idx] += 1;
      }
    }

    const sumSq = embedding.reduce((acc: number, val: number) => acc + val * val, 0);
    const norm = Math.sqrt(sumSq) || 1;
    return embedding.map((val: number): number => val / norm);
  }

  /**
   * A pergunta precisa ser representada como o índice foi: vetores locais não se comparam com os
   * da API (tamanhos diferentes dariam pontuações sem sentido).
   */
  private async embedQuery(query: string): Promise<number[]> {
    const indexDim = this.vectorItems[0]?.embedding?.length ?? 0;
    if (this.aiAvailable && indexDim !== LOCAL_EMBEDDING_DIM) {
      const name = this.configService.get<string>('GEMINI_EMBEDDING_MODEL') || DEFAULT_EMBEDDING_MODEL;
      // o executor avisa a falha no log e devolve lista vazia: aí vale o vetor local
      const values = await this.executor!.generateEmbedding(query, name);
      if (values.length) return values;
    }
    return this.generateQueryEmbedding(query);
  }

  async queryWiki(dto: WikiQueryDto): Promise<WikiQueryResponseDto> {
    const topK = dto.topK || 5;
    const maxDepth = dto.maxDepth || 2;
    const query = String(dto.query).trim();

    const queryEmbedding = await this.embedQuery(query);

    const scored = this.vectorItems.map((item) => ({
      item,
      score: this.computeCosineSimilarity(queryEmbedding, item.embedding || []),
    }));

    scored.sort((a, b) => b.score - a.score);
    const topMatches = scored.slice(0, topK);

    const sources: WikiSourceDto[] = topMatches.map((m) => ({
      path: m.item.path,
      score: Math.round(m.score * 100) / 100,
      snippet: m.item.snippet,
    }));

    const matchedNodeIds = new Set(topMatches.map((m) => m.item.id));
    const resultNodeIds = new Set<string>(matchedNodeIds);

    for (let depth = 0; depth < maxDepth; depth++) {
      const currentIds = Array.from(resultNodeIds);
      for (const edge of this.edges) {
        if (currentIds.includes(edge.source)) {
          resultNodeIds.add(edge.target);
        }
        if (currentIds.includes(edge.target)) {
          resultNodeIds.add(edge.source);
        }
      }
    }

    const graphNodes: GraphNodeDto[] = this.nodes
      .filter((n) => resultNodeIds.has(n.id))
      .map((n) => ({ id: n.id, label: n.label, type: n.type }));

    const graphEdges: GraphEdgeDto[] = this.edges
      .filter((e) => resultNodeIds.has(e.source) && resultNodeIds.has(e.target))
      .map((e) => ({ source: e.source, target: e.target, relationship: e.relationship }));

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
        // sem aviso, um modelo descontinuado passava meses devolvendo o texto de reserva
        this.logger.warn(`Resposta do wiki falhou (${name}): ${String(err)}`);
        answer = `Com base na busca local (Score de relevância top fontes: ${sources.map((s) => s.path).join(', ')}), encontrei ${sources.length} referências principais.`;
      }
    } else {
      answer = `[Modo Offline/Busca Local] Encontradas ${sources.length} fontes relevantes para a consulta "${query}". Principais fontes: ${sources
        .slice(0, 3)
        .map((s) => s.path)
        .join(', ')}.`;
    }

    return {
      answer,
      sources,
      graphNodes,
      graphEdges,
    };
  }
}
