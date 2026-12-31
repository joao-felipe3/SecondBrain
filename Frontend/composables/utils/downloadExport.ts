import { apiErrorMessage, apiRequest } from '~/composables/api/http';
import { todayKey } from '~/composables/utils/dayKeys';

interface AppFiles {
  save(file: { name: string; text: string; type: string }): Promise<void>;
}

type CapacitorGlobal = { Capacitor?: { Plugins?: { Files?: AppFiles } } };

/** O arquivo não foi salvo, por um motivo que a pessoa entende. */
class NotSaved extends Error {}

/** Lança quando não há como salvar: a tela do app Android não baixa arquivos, e um APK antigo não os grava. */
export function assertCanSave(): void {
  const app = (globalThis as CapacitorGlobal).Capacitor;
  if (app && !app.Plugins?.Files)
    throw new NotSaved('Atualize o app para salvar o arquivo, ou faça pelo computador.');
}

/** Salva um arquivo de texto no aparelho, no app ou no navegador. Lança se ele não foi salvo. */
export async function saveFile(
  name: string,
  data: string | ArrayBuffer,
  type = 'application/json',
): Promise<void> {
  assertCanSave();
  const files = (globalThis as CapacitorGlobal).Capacitor?.Plugins?.Files;
  if (files) {
    const text = typeof data === 'string' ? data : new TextDecoder().decode(data);
    await files.save({ name, text, type }).catch((cause: { code?: string }) => {
      throw new NotSaved(
        cause?.code === 'CANCELLED' ? 'Você não salvou o arquivo.' : 'Não deu para gravar o arquivo.',
      );
    });
    return;
  }
  const url = URL.createObjectURL(new Blob([data], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  // o navegador ainda lê o endereço por um instante depois do clique
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** Baixa o "Exportar tudo" e devolve o nome do arquivo. Lança se ele não foi salvo. */
export async function downloadExport(): Promise<string> {
  assertCanSave();
  const data = await apiRequest<ArrayBuffer>('/data-export', { responseType: 'arrayBuffer' });
  const name = `second-brain-${todayKey()}.json`;
  await saveFile(name, data);
  return name;
}

export const exportErrorMessage = (cause: unknown, fallback: string): string =>
  cause instanceof NotSaved ? cause.message : apiErrorMessage(cause, fallback);
