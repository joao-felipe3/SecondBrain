// Confirmações do app (no lugar do `confirm` do navegador): uma pergunta por vez, exibida pelo
// ConfirmHost; quem pergunta espera a resposta.
import { readonly, ref } from 'vue';

export interface ConfirmOptions {
  title: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  /** ação que apaga ou descarta algo */
  danger?: boolean;
}

const current = ref<ConfirmOptions | null>(null);
let resolver: ((answer: boolean) => void) | null = null;

export function answerConfirm(answer: boolean) {
  const resolve = resolver;
  resolver = null;
  current.value = null;
  resolve?.(answer);
}

export function askConfirm(options: ConfirmOptions): Promise<boolean> {
  answerConfirm(false); // uma pergunta anterior sem resposta conta como "não"
  current.value = options;
  return new Promise((resolve) => {
    resolver = resolve;
  });
}

export const useConfirmState = () => ({ question: readonly(current), answer: answerConfirm });
