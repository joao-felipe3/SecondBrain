import { inject, type InjectionKey } from 'vue';

export type AfterSave = (done: () => void) => void;

export const AFTER_SAVE: InjectionKey<AfterSave> = Symbol('quarto: depois de salvar');

/**
 * Chame logo depois do `emit` que salva: o que vier aqui (limpar o formulário, fechar a edição) só acontece se
 * o servidor aceitou. Se falhou, o texto continua na tela.
 */
export const useAfterSave = (): AfterSave => inject(AFTER_SAVE, (done) => done(), false);
