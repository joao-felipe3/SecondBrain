// Aviso leve de vital crítico (Fase 14, item 7): quando avisar e o texto de cada um. Sem número nem cobrança.
import { VITAL_THRESHOLDS } from '../gamification/rules/vitals-view.util';

/** A Durabilidade fica de fora: a armadura avariada já tem o aviso dela. */
export type AlertVital = 'hp' | 'energy' | 'sanity';

/** Só avisa ao cruzar o limiar para baixo; quem já estava crítico não é avisado de novo. */
export function crossedCritical(vital: AlertVital, before: number, after: number): boolean {
  const { critical } = VITAL_THRESHOLDS[vital];
  return before >= critical && after < critical;
}

/** Com um contrato de foco valendo, o aviso lembra que dá para voltar ao modo Guardião (Fase 13, item 19). */
export const CONTRACT_HINT =
  ' Seu contrato de foco pode acabar agora: na Torre de Vigília, em Contrato de foco, dá para voltar ao modo Guardião.';

export const VITAL_ALERT_TEXT: Record<AlertVital, { title: string; message: string }> = {
  hp: {
    title: 'Sua vida está baixa',
    message: 'Cada missão concluída devolve um pouco de vida. Uma pequena já serve.',
  },
  energy: {
    title: 'A energia está no fim',
    message: 'Que tal uma pausa, um copo de água e deixar a missão pesada para depois?',
  },
  sanity: {
    title: 'A pressão está alta',
    message: 'Que tal uma pausa curta ou uma missão leve? Concluir algo pequeno já ajuda a recuperar.',
  },
};
