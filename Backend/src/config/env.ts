/**
 * Variáveis de ambiente do Backend: um só lugar para ler e validar (Fase 7, Onda 0, achado B-05).
 *
 * - Ler: use `envString`, `envNumber` e `envFlag`, nunca `process.env.X` solto. Os limites de cada valor (mínimo,
 *   máximo) continuam no ponto de uso, porque são regra de negócio; aqui só se lê e converte.
 * - Validar: `validateEnv` roda na subida (`ConfigModule.forRoot({ validate })`). Variável obrigatória faltando
 *   impede o app de subir; número inválido vira aviso e o valor padrão do ponto de uso continua valendo.
 * - Catalogar: `ENV_CATALOG` lista todas as variáveis que o código lê. Uma variável nova entra aqui.
 *
 * As funções leem `process.env` a cada chamada (e não uma cópia feita na subida), como o código fazia antes: os
 * testes que mudam o ambiente em tempo de execução continuam funcionando.
 */
import { Logger } from '@nestjs/common';
import { z } from 'zod';

const TRUE_VALUES = new Set(['1', 'true', 'yes', 'on']);

/** Texto aparado, ou `undefined` quando a variável não existe ou está vazia. */
export function envString(name: string): string | undefined {
  const raw = process.env[name];
  if (raw === undefined || raw === null) return undefined;
  const trimmed = String(raw).trim();
  return trimmed === '' ? undefined : trimmed;
}

/** Número, ou `undefined` quando a variável não existe, está vazia ou não é um número finito. */
export function envNumber(name: string): number | undefined {
  const raw = envString(name);
  if (raw === undefined) return undefined;
  const n = Number(raw);
  return Number.isFinite(n) ? n : undefined;
}

/** Liga/desliga: `1`, `true`, `yes` ou `on` (sem diferenciar maiúsculas) é ligado; vazio usa o padrão. */
export function envFlag(name: string, defaultValue = false): boolean {
  const raw = envString(name);
  if (raw === undefined) return defaultValue;
  return TRUE_VALUES.has(raw.toLowerCase());
}

export function isTestEnv(): boolean {
  return process.env.NODE_ENV === 'test';
}

/**
 * Se este servidor cuida do que roda sozinho: lembretes, fila, regras e o que ficou pela metade. Só um pode, e é o de uso
 * (`NODE_ENV=production`). Um de desenvolvimento com o banco de uso aberto e sem as chaves do push daria por avisado um
 * lembrete que nunca chegou.
 */
export function runsBackgroundWork(): boolean {
  return envFlag('BACKGROUND_WORK', process.env.NODE_ENV === 'production');
}

type EnvKind = 'string' | 'number' | 'flag' | 'secret';

interface EnvEntry {
  kind: EnvKind;
  description: string;
  required?: boolean;
}

/** Todas as variáveis que o código lê, por área. */
export const ENV_CATALOG: Record<string, EnvEntry> = {
  // Servidor e banco
  MONGODB_URI: { kind: 'secret', required: true, description: 'Conexão do MongoDB' },
  HEARTBEAT_URL: {
    kind: 'secret',
    description: 'Endereço que recebe o sinal de vida do app; sem ele, não há aviso de queda',
  },
  // Backup (guia em Project/BACKUP.md)
  BACKUP_DIR: {
    kind: 'string',
    description: 'Pasta onde os backups são guardados; com ela, sai um por dia sozinho',
  },
  BACKUP_PASSPHRASE: {
    kind: 'secret',
    description: 'Senha dos backups (16 caracteres ou mais); sem ela não há como abri-los',
  },
  BACKUP_KEEP_DAYS: { kind: 'number', description: 'Dias que um backup é guardado (30)' },
  REAL_DATABASE: {
    kind: 'flag',
    description: 'Abre o banco de uso, e não o de teste (ligado só com `NODE_ENV=production`)',
  },
  RESTORE_MONGODB_URI: { kind: 'secret', description: 'Banco vazio que recebe a restauração' },
  MONGODB_MAX_POOL_SIZE: { kind: 'number', description: 'Conexões máximas no pool (10)' },
  MONGODB_MIN_POOL_SIZE: { kind: 'number', description: 'Conexões mínimas no pool (1)' },
  MONGODB_SERVER_SELECTION_TIMEOUT_MS: {
    kind: 'number',
    description: 'Espera para achar o servidor (8000)',
  },
  MONGODB_CONNECT_TIMEOUT_MS: { kind: 'number', description: 'Espera para conectar (10000)' },
  MONGODB_SOCKET_TIMEOUT_MS: { kind: 'number', description: 'Espera de leitura (120000)' },
  MONGODB_MAX_IDLE_TIME_MS: { kind: 'number', description: 'Conexão parada antes de fechar (60000)' },
  MONGODB_WAIT_QUEUE_TIMEOUT_MS: { kind: 'number', description: 'Espera por conexão livre (20000)' },
  MONGODB_HEARTBEAT_FREQUENCY_MS: { kind: 'number', description: 'Intervalo do batimento (5000)' },
  MONGOOSE_DEBUG: { kind: 'flag', description: 'Registra as consultas do Mongoose' },
  PORT: { kind: 'number', description: 'Porta HTTP (3000)' },
  SITE_DIR: {
    kind: 'string',
    description:
      'Pasta do site pronto; com ela, o Backend entrega o site e a API fica em `/api` (só na nuvem)',
  },
  TRUST_PROXY_HOPS: {
    kind: 'number',
    description: 'Proxies na frente do Backend (0); na nuvem, 1, para saber o endereço de quem acessa',
  },
  BODY_LIMIT: {
    kind: 'string',
    description: 'Tamanho máximo do corpo nas rotas em lote (10mb); nas outras é 1mb',
  },
  REQUESTS_PER_MINUTE: {
    kind: 'number',
    description: 'Pedidos por minuto e por endereço, com a sessão exigida (600)',
  },
  AUTH_REQUIRED: {
    kind: 'flag',
    description: 'Exige sessão em toda rota não pública (desligado; ligado na nuvem)',
  },
  CORS_ORIGINS: {
    kind: 'string',
    description: 'Endereços do site que podem usar a API, separados por vírgula (os do computador)',
  },
  NODE_ENV: { kind: 'string', description: 'Ambiente; `test` desliga a IA' },
  BACKGROUND_WORK: {
    kind: 'flag',
    description: 'Cuida de lembretes, fila e regras (ligado só com `NODE_ENV=production`)',
  },

  // Fase 10: webhook do GitHub e Web Push (sem as chaves, os dois ficam desligados)
  GITHUB_WEBHOOK_SECRET: {
    kind: 'secret',
    description: 'Segredo do webhook do GitHub (`push` e `pull_request`)',
  },
  VAPID_PUBLIC_KEY: { kind: 'string', description: 'Chave pública do Web Push (`npm run push:keys`)' },
  VAPID_PRIVATE_KEY: { kind: 'secret', description: 'Chave privada do Web Push' },
  VAPID_SUBJECT: { kind: 'string', description: 'Contato do Web Push (mailto:)' },
  FCM_SERVICE_ACCOUNT: {
    kind: 'secret',
    description: 'Conta de serviço do Firebase em base64: avisos do app Android',
  },
  REDIS_URL: { kind: 'secret', description: 'Redis opcional; sem ele o cache fica em memória' },
  REDIS_HOST: { kind: 'string', description: 'Redis (forma antiga, sem URL)' },
  REDIS_PORT: { kind: 'number', description: 'Redis (forma antiga, sem URL)' },

  // Eventos de domínio
  EVENTS_REDIS_PUBSUB: {
    kind: 'flag',
    description: 'Repassa os eventos ao Redis (canal `domain-events`); desligado, só o processo os ouve',
  },

  // IA (Gemini)
  AI_DAILY_BUDGET_USD: {
    kind: 'number',
    description: 'Teto diário de gasto com IA em dólares, somando os modelos (1); 0 desliga a IA paga',
  },
  GEMINI_API_KEY: { kind: 'secret', description: 'Chave da IA (ou GOOGLE_API_KEY)' },
  GOOGLE_API_KEY: { kind: 'secret', description: 'Chave da IA (alternativa)' },
  GEMINI_MODEL: { kind: 'string', description: 'Modelo padrão (gemma-4-31b-it)' },
  GEMINI_FALLBACK_MODEL: { kind: 'string', description: 'Modelo de reserva (gemini-2.5-flash-lite)' },
  GEMINI_STRONG_MODEL: { kind: 'string', description: 'Modelo forte, quando pedido' },
  GEMINI_STRONG_MODEL_MAX_CALLS_PER_DAY: {
    kind: 'number',
    description: 'Limite diário do modelo forte',
  },
  GEMINI_DEEP_RESEARCH_MODEL: {
    kind: 'string',
    description: 'Modelo da Pesquisa Profunda (deep-research-preview-04-2026); off desliga',
  },
  GEMINI_DEEP_RESEARCH_MAX_CALLS_PER_DAY: {
    kind: 'number',
    description: 'Limite diário de chamadas de pesquisa profunda (padrão 2)',
  },
  GEMINI_EMBEDDING_MODEL: { kind: 'string', description: 'Modelo de embeddings (off desliga)' },
  GEMINI_JSON_MODE: { kind: 'string', description: 'Força o modo JSON' },
  GEMINI_THINKING_LEVEL: { kind: 'string', description: 'Nível de raciocínio (low)' },
  BARD_SONG_ENABLED: {
    kind: 'flag',
    description: 'Canto do Bardo no Lyria (ligado; pago, ~US$ 0,04 por semana)',
  },
  BARD_SONG_MODEL: { kind: 'string', description: 'Modelo do canto do Bardo (lyria-3-clip-preview)' },
  MENTOR_AI_ENABLED: {
    kind: 'flag',
    description:
      'Fala do Mestre escrita pela IA (ligado; 1 pedido de texto por semana; sem ela, frase local)',
  },

  // Dependências e caminho crítico
  CPM_DEP_INFER_MODEL: { kind: 'string', description: 'Modelo da inferência de dependências' },
  CPM_DEP_INFER_CONCURRENCY: { kind: 'number', description: 'Folhas inferidas em paralelo (2, 1 a 6)' },
  CPM_DEP_INFER_TIMEOUT_MS: { kind: 'number', description: 'Tempo máximo por folha (45000)' },
  CPM_DEP_INFER_MAX_EDGES: { kind: 'number', description: 'Arestas máximas por folha (60)' },
  CPM_DEP_INFER_MAX_TOKENS: { kind: 'number', description: 'Tokens máximos da resposta' },
  CPM_DEP_INFER_INTERLEAF_MAX_EDGES: { kind: 'number', description: 'Arestas máximas entre folhas' },
  CPM_DEP_INFER_INTERLEAF_MAX_TOKENS: { kind: 'number', description: 'Tokens máximos entre folhas' },
  CPM_DEP_INFER_VERBOSE: { kind: 'flag', description: 'Log detalhado da inferência' },
  CPM_INTERLEAF_SUPPLEMENT: { kind: 'flag', description: 'Completa cadeias entre folhas (ligado)' },
  CPM_INTERLEAF_TARGET_CHAINS: { kind: 'number', description: 'Cadeias-alvo entre folhas (3, 1 a 6)' },

  // Ondas
  ROLLING_WAVE_DAILY_CAPACITY_HOURS: { kind: 'number', description: 'Horas por dia nas ondas (6)' },
  ROLLING_WAVE_TARGET_HOURS: { kind: 'number', description: 'Horas-alvo de uma onda' },

  // Geração de WBS
  WBS_ANTI_REPEAT_MAX_TITLES: { kind: 'number', description: 'Títulos lembrados contra repetição' },
  WBS_COMPACT_OUTPUT: { kind: 'flag', description: 'Saída compacta nos prompts de microtarefa' },
  WBS_TWO_PASS_DETAILS: { kind: 'flag', description: 'Detalha em duas passadas' },
  WBS_TIMING_DEBUG: { kind: 'flag', description: 'Log de tempos da geração' },
  WBS_CACHE_DEBUG: { kind: 'flag', description: 'Log do cache' },
  WBS_PREFETCH_DEBUG: { kind: 'flag', description: 'Log do pré-carregamento de folhas' },
  WBS_PREFETCH_TTL_SECONDS: { kind: 'number', description: 'Validade do pré-carregamento (900)' },
  WBS_PREFETCH_BUFFER_SIZE: { kind: 'number', description: 'Folhas pré-carregadas por projeto (2)' },
  WBS_PREFETCH_CONCURRENCY: { kind: 'number', description: 'Pré-carregamentos em paralelo (2)' },
  WBS_VERBOSE_TASK_LOGS: { kind: 'flag', description: 'Log de cada tarefa gerada' },
  WBS_DEBUG_CACHE: { kind: 'flag', description: 'Log do cache (WBS)' },
  WBS_DEBUG_LLM: { kind: 'flag', description: 'Log das chamadas de IA (WBS)' },
  WBS_DEBUG_TIMING: { kind: 'flag', description: 'Log de tempos (WBS)' },
  WBS_DEBUG_VALIDATION: { kind: 'flag', description: 'Log da validação (WBS)' },
  WBS_GEMINI_MODEL: { kind: 'string', description: 'Modelo da WBS' },
  WBS_FAST_MODEL: { kind: 'string', description: 'Modelo rápido da WBS' },
  WBS_DETAILS_MODEL: { kind: 'string', description: 'Modelo do detalhamento' },
  WBS_MODEL_OVERRIDE: { kind: 'string', description: 'Força um modelo na WBS' },
  WBS_GENERATION_MODEL_OVERRIDE: { kind: 'string', description: 'Força um modelo na geração' },
  WBS_MAX_OUTPUT_TOKENS: { kind: 'number', description: 'Tokens máximos da resposta' },
  WBS_MAX_OUTPUT_TOKENS_RETRY: { kind: 'number', description: 'Tokens máximos na repetição' },
  WBS_DETAILS_MAX_OUTPUT_TOKENS: { kind: 'number', description: 'Tokens máximos do detalhamento' },
  WBS_DETAILS_MAX_OUTPUT_TOKENS_RETRY: { kind: 'number', description: 'Idem, na repetição' },
  WBS_DETAILS_BATCH_MAX_OUTPUT_TOKENS: { kind: 'number', description: 'Tokens máximos por lote' },
  WBS_DETAILS_BATCH_MAX_OUTPUT_TOKENS_RETRY: { kind: 'number', description: 'Idem, na repetição' },
  WBS_DETAILS_BATCH_SIZE: { kind: 'number', description: 'Itens por lote de detalhamento' },
  WBS_DETAILS_BATCH_CONCURRENCY: { kind: 'number', description: 'Lotes em paralelo' },
  WBS_DETAILS_CONCURRENCY: { kind: 'number', description: 'Detalhamentos em paralelo' },
  WBS_SLICE_CONCURRENCY: { kind: 'number', description: 'Fatias em paralelo' },
  WBS_MAX_PER_CALL: { kind: 'number', description: 'Itens por chamada' },
  WBS_DEFAULT_POMODOROS: { kind: 'number', description: 'Pomodoros padrão por microtarefa' },
  WBS_MAX_POMODOROS: { kind: 'number', description: 'Pomodoros máximos por microtarefa' },
  WBS_MICRO_TASK_MIN_MINUTES: { kind: 'number', description: 'Duração mínima de microtarefa' },
  WBS_MICRO_TASK_MAX_MINUTES: { kind: 'number', description: 'Duração máxima de microtarefa' },
  WBS_MILESTONE_EVERY_MINUTES: { kind: 'number', description: 'Intervalo entre marcos' },
  WBS_MILESTONE_REQUIRED_MIN_MINUTES: {
    kind: 'number',
    description: 'Tamanho mínimo para exigir marco',
  },
  WBS_MAX_CHILDREN_WARNING: { kind: 'number', description: 'Filhos por nó antes do aviso' },
  WBS_MIN_ELEITOR_PERCENT: { kind: 'number', description: 'Percentual mínimo (auditoria)' },
  WBS_MAX_ELEITOR_PERCENT: { kind: 'number', description: 'Percentual máximo (auditoria)' },
};

/** Prefixos do projeto: variável com um deles e fora do catálogo provavelmente é sobra de configuração antiga. */
const OWN_PREFIXES = ['MONGODB_', 'GEMINI_', 'CPM_', 'WBS_', 'ROLLING_WAVE_', 'REDIS_', 'EVENTS_'];

const requiredSchema = z.object(
  Object.fromEntries(
    Object.entries(ENV_CATALOG)
      .filter(([, entry]) => entry.required)
      .map(([name]) => [name, z.string().trim().min(1, `${name} é obrigatória`)]),
  ),
);

function textOf(value: unknown): string {
  return typeof value === 'string' || typeof value === 'number' ? String(value).trim() : '';
}

export interface EnvReport {
  missing: string[];
  invalidNumbers: string[];
  unknown: string[];
}

/** Confere o ambiente sem lançar erro: o que falta, o que não é número e o que ninguém lê. */
export function checkEnv(env: Record<string, unknown>): EnvReport {
  const parsed = requiredSchema.safeParse(env);
  const missing = parsed.success ? [] : parsed.error.issues.map((issue) => String(issue.path[0]));

  const invalidNumbers = Object.entries(ENV_CATALOG)
    .filter(([name, entry]) => {
      if (entry.kind !== 'number') return false;
      const raw = textOf(env[name]);
      if (raw === '') return false;
      return !Number.isFinite(Number(raw));
    })
    .map(([name]) => name);

  const unknown = Object.keys(env).filter(
    (name) => OWN_PREFIXES.some((prefix) => name.startsWith(prefix)) && !(name in ENV_CATALOG),
  );

  return { missing, invalidNumbers, unknown };
}

/** Usado pelo `ConfigModule`: lança erro só se faltar variável obrigatória; o resto vira aviso no log. */
export function validateEnv(env: Record<string, unknown>): Record<string, unknown> {
  const report = checkEnv(env);
  if (report.missing.length) {
    throw new Error(`Variáveis de ambiente obrigatórias faltando: ${report.missing.join(', ')}`);
  }
  const logger = new Logger('Env');
  if (report.invalidNumbers.length) {
    logger.warn(`Não são números (vale o padrão): ${report.invalidNumbers.join(', ')}`);
  }
  if (report.unknown.length) {
    logger.warn(`Ninguém lê estas variáveis (sobra de configuração?): ${report.unknown.join(', ')}`);
  }
  return env;
}
