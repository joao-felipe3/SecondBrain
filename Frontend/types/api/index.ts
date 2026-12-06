// Tipos gerados do OpenAPI do Backend (Fase 7, F-02). Não editar `schema.d.ts` à mão: rode
// `npm run openapi:export` no Backend e `npm run api:types` aqui.
import type { components, paths } from './schema';

export type { components, paths };

/** Os schemas do Backend (DTOs de entrada e as poucas respostas documentadas). */
export type ApiSchemas = components['schemas'];

/** O corpo que o Backend aceita, pelo nome do DTO: `ApiBody<'MoveTaskStatusDto'>`. */
export type ApiBody<K extends keyof ApiSchemas> = ApiSchemas[K];
