import { apiErrorMessage, apiRequest } from '~/composables/api/http';
import { todayKey } from '~/composables/utils/dayKeys';

interface AppFiles {
  save(file: { name: string; text: string }): Promise<void>;
}

type CapacitorGlobal = { Capacitor?: { Plugins?: { Files?: AppFiles } } };

/** O arquivo não foi salvo, por um motivo que a pessoa entende. */
class NotSaved extends Error {}

/** Baixa o "Exportar tudo" e devolve o nome do arquivo. Lança se ele não foi salvo. */
export async function downloadExport(): Promise<string> {
  const app = (globalThis as CapacitorGlobal).Capacitor;
  const files = app?.Plugins?.Files;
  // a tela do app Android não baixa arquivos, e um APK antigo não tem como salvar
  if (app && !files)
    throw new NotSaved('Atualize o app para salvar o arquivo, ou faça pelo computador.');
  const data = await apiRequest<ArrayBuffer>('/data-export', { responseType: 'arrayBuffer' });
  const name = `second-brain-${todayKey()}.json`;
  if (files) {
    await files
      .save({ name, text: new TextDecoder().decode(data) })
      .catch((cause: { code?: string }) => {
        throw new NotSaved(
          cause?.code === 'CANCELLED' ? 'Você não salvou o arquivo.' : 'Não deu para gravar o arquivo.',
        );
      });
    return name;
  }
  const url = URL.createObjectURL(new Blob([data], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  // o navegador ainda lê o endereço por um instante depois do clique
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return name;
}

export const exportErrorMessage = (cause: unknown, fallback: string): string =>
  cause instanceof NotSaved ? cause.message : apiErrorMessage(cause, fallback);
