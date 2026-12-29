import { randomUUID } from 'crypto';
import type { TutorTone } from './academy.rules';

export const RESOURCE_KINDS = ['article', 'docs', 'video', 'course', 'other'] as const;
export type StudyResourceKind = (typeof RESOURCE_KINDS)[number];

export const RESOURCE_SOURCES = ['manual', 'curation', 'deep-research'] as const;
export type StudyResourceSource = (typeof RESOURCE_SOURCES)[number];

export const SUMMARY_DEPTHS = ['eli10', 'practical', 'deep'] as const;
export type StudySummaryDepth = (typeof SUMMARY_DEPTHS)[number];

export const DEEP_RESEARCH_STATES = ['idle', 'running', 'completed', 'failed'] as const;
export type DeepResearchState = (typeof DEEP_RESEARCH_STATES)[number];

export interface StudyResourceData {
  id: string;
  title: string;
  url: string;
  kind: StudyResourceKind;
  note: string;
  source: StudyResourceSource;
  addedAt: Date;
}

export interface StudySummaryData {
  id: string;
  depth: StudySummaryDepth;
  summary: string;
  analogy: string;
  keyPoints: string[];
  checkQuestion: string;
  source: 'ai' | 'rule';
  generatedAt: Date;
}

export interface StudyDeepResearchSource {
  title: string;
  url: string;
  mentions: number;
}

export interface StudyDeepResearchData {
  status: DeepResearchState;
  taskId: string | null;
  model: string | null;
  startedAt: Date | null;
  completedAt: Date | null;
  report: string;
  sources: StudyDeepResearchSource[];
  error: string | null;
}

export function makeStudyItemId(prefix: 'res' | 'sum'): string {
  return `${prefix}-${randomUUID().slice(0, 10)}`;
}

/** Permite apenas URLs http/https válidas, bloqueando esquemas inseguros (javascript:, data:, etc.). */
export function normalizeSafeUrl(raw: string): string | null {
  const trimmed = String(raw ?? '').trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

/** Infere a categoria de um link de estudo pelo domínio ou título. */
export function classifyResourceKind(url: string, title = ''): StudyResourceKind {
  const lowerUrl = url.toLowerCase();
  const lowerTitle = title.toLowerCase();
  if (/(youtube\.com|youtu\.be|vimeo\.com|ted\.com\/talks)/.test(lowerUrl)) return 'video';
  if (
    /(developer\.mozilla\.org|docs\.|wikipedia\.org|readthedocs|devdocs|w3\.org|rfc-editor|plato\.stanford\.edu|iep\.utm\.edu)/.test(
      lowerUrl,
    ) ||
    /\b(documenta[çc][ãa]o|docs|refer[êe]ncia|manual)\b/.test(lowerTitle)
  ) {
    return 'docs';
  }
  if (/(coursera|edx\.org|khanacademy|ocw\.mit\.edu|freecodecamp|classcentral)/.test(lowerUrl)) {
    return 'course';
  }
  return 'article';
}

const MAX_RESOURCES_PER_MODULE = 20;

export function mergeModuleResources(
  existing: readonly StudyResourceData[],
  incoming: readonly Omit<StudyResourceData, 'id' | 'addedAt'>[],
): { merged: StudyResourceData[]; addedCount: number } {
  const seen = new Set(existing.map((item) => item.url.toLowerCase()));
  const next = [...existing];
  let addedCount = 0;

  for (const item of incoming) {
    if (next.length >= MAX_RESOURCES_PER_MODULE) break;
    const safeUrl = normalizeSafeUrl(item.url);
    if (!safeUrl) continue;
    const key = safeUrl.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    next.push({
      id: makeStudyItemId('res'),
      title: (item.title.trim() || safeUrl).slice(0, 160),
      url: safeUrl,
      kind: item.kind,
      note: item.note.trim().slice(0, 280),
      source: item.source,
      addedAt: new Date(),
    });
    addedCount++;
  }

  return { merged: next, addedCount };
}

export function buildFallbackSummary(input: {
  topic: string;
  moduleTitle: string;
  moduleSummary: string;
  objectives: readonly string[];
  depth: StudySummaryDepth;
}): Omit<StudySummaryData, 'id' | 'generatedAt'> {
  const mod = input.moduleTitle.trim() || input.topic.trim();
  const baseDesc =
    input.moduleSummary.trim() || `Etapa focada em compreender ${mod} dentro de ${input.topic}.`;
  const keyPoints = input.objectives.length
    ? input.objectives.slice(0, 5)
    : [
        `Definir o papel de "${mod}" dentro de ${input.topic}`,
        'Construir um exemplo próprio sem consultar anotações',
        'Anotar qual parte ainda gera dúvida para levar ao tutor',
      ];

  if (input.depth === 'eli10') {
    return {
      depth: 'eli10',
      summary: `Pense em "${mod}" como uma peça básica de um jogo de montar sobre ${input.topic}. ${baseDesc} Antes de decorar regras difíceis, foque em entender qual problema essa peça resolve e o que acontece quando ela falta.`,
      analogy: `É como aprender a cozinhar provando cada tempero separado antes de juntar tudo na panela: quando você reconhece o efeito de "${mod}" sozinho, fica fácil usar na receita inteira.`,
      keyPoints,
      checkQuestion: `Como você explicaria "${mod}" em duas frases simples para alguém que nunca estudou ${input.topic}?`,
      source: 'rule',
    };
  }

  if (input.depth === 'deep') {
    return {
      depth: 'deep',
      summary: `No nível aprofundado, "${mod}" exige olhar para além da definição superficial em ${input.topic}. ${baseDesc} Compare as premissas por trás desse mecanismo, mapeie onde ele funciona bem, onde quebra e quais alternativas competem com ele.`,
      analogy: `Pense como um engenheiro inspecionando uma ponte sob carga: não basta saber que ela liga dois lados — importa entender onde está a tensão estrutural e qual limite faz o modelo ceder.`,
      keyPoints,
      checkQuestion: `Em que cenário real "${mod}" deixaria de ser a melhor abordagem dentro de ${input.topic}, e qual seria o trade-off?`,
      source: 'rule',
    };
  }

  return {
    depth: 'practical',
    summary: `Na prática, "${mod}" é um bloco de trabalho dentro de ${input.topic}. ${baseDesc} Conecte cada conceito diretamente a um exemplo curto para transformar leitura passiva em memória ativa.`,
    analogy: `Funciona como um mapa de bolso: você não precisa decorar todas as ruas da cidade, só reconhecer os pontos de referência principais de "${mod}" para não se perder ao aplicar.`,
    keyPoints,
    checkQuestion: `Qual mini-exemplo concreto você consegue montar em 3 minutos usando "${mod}"?`,
    source: 'rule',
  };
}

export function buildFallbackTutorReply(input: {
  tutorName: string;
  tone: TutorTone;
  topic: string;
  moduleTitle?: string | null;
  question: string;
}): { answer: string; followUpSuggestions: string[] } {
  const scope = input.moduleTitle ? `módulo "${input.moduleTitle}"` : `tema "${input.topic}"`;
  const lead =
    input.tone === 'socratic'
      ? `Boa pergunta sobre o ${scope}. Antes de irmos direto à resposta pronta: qual hipótese você já tem sobre "${input.question.slice(0, 90)}"?`
      : `Estou operando no modo local (sem chamada à IA agora) para o ${scope}.`;

  return {
    answer: `${lead}\n\nPara destravar sua dúvida sem perder o ritmo:\n1. Quebre a pergunta em um exemplo mínimo concreto.\n2. Confira os objetivos e materiais curados do módulo.\n3. Se quiser uma resposta completa gerada pelo tutor "${input.tutorName}", confirme se "Usar IA nesta trilha" está ativo nas configurações.`,
    followUpSuggestions: [
      `Me dê um exemplo mínimo prático sobre ${input.moduleTitle ?? input.topic}`,
      'Quais são os erros mais comuns nessa etapa?',
    ],
  };
}
