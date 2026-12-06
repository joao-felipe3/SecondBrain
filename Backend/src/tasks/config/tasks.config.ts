import { ConfigType, registerAs } from '@nestjs/config';
import { envFlag, envNumber } from '../../config/env';

const clamp = (value: number, min: number, max: number): number => Math.max(min, Math.min(value, max));

/**
 * Configuração do módulo de tarefas, agrupada com `registerAs` (Fase 7, onda B; o B-05 deixou isso para cá). As
 * variáveis continuam lidas e validadas por `config/env.ts`; aqui elas ganham nome, padrão e limites num lugar só, e
 * os serviços recebem o objeto pronto por injeção (`@Inject(tasksConfig.KEY)`) em vez de ler o ambiente no meio do
 * código. Os valores são lidos uma vez, na subida.
 */
export const tasksConfig = registerAs('tasks', () => ({
  dependencyInference: {
    /** folhas inferidas em paralelo (CPM_DEP_INFER_CONCURRENCY: 2, de 1 a 6) */
    concurrency: clamp(envNumber('CPM_DEP_INFER_CONCURRENCY') ?? 2, 1, 6),
    /** tempo máximo por folha (CPM_DEP_INFER_TIMEOUT_MS: 45 s, de 5 s a 3 min) */
    timeoutMs: clamp(envNumber('CPM_DEP_INFER_TIMEOUT_MS') ?? 45_000, 5_000, 180_000),
    /** completa cadeias entre folhas quando a IA devolve um grafo esparso (CPM_INTERLEAF_SUPPLEMENT: ligado) */
    interLeafSupplement: envFlag('CPM_INTERLEAF_SUPPLEMENT', true),
    /** cadeias-alvo entre folhas (CPM_INTERLEAF_TARGET_CHAINS: 3, de 1 a 6) */
    interLeafTargetChains: (() => {
      const raw = envNumber('CPM_INTERLEAF_TARGET_CHAINS') ?? 3;
      return clamp(Number.isFinite(raw) ? Math.floor(raw) : 3, 1, 6);
    })(),
  },
}));

export type TasksConfig = ConfigType<typeof tasksConfig>;
