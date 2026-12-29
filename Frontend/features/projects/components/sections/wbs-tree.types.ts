import type { InjectionKey, Ref } from 'vue';

/** Nó da árvore da WBS como a tela usa. Fica fora dos componentes para o nó e a árvore não se importarem (F-05). */
export interface WBSNode {
  _id?: string;
  name: string;
  description?: string;
  level: number;
  parentId?: string;
  estimatedHours: number;
  order?: number;
  children?: WBSNode[];
}

/** O pacote tocado no celular (id, ou o próprio nó enquanto não foi gravado) */
export const PICKED_NODE: InjectionKey<Ref<string | WBSNode | null>> = Symbol('wbs-picked-node');
