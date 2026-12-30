import { apiRequest } from '~/composables/api/http';
import { todayKey } from '~/composables/utils/dayKeys';

/** Baixa o "Exportar tudo" e devolve o nome do arquivo. */
export async function downloadExport(): Promise<string> {
  const file = await apiRequest<ArrayBuffer>('/data-export', { responseType: 'arrayBuffer' });
  const url = URL.createObjectURL(new Blob([file], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `second-brain-${todayKey()}.json`;
  link.click();
  // o navegador ainda lê o endereço por um instante depois do clique
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return link.download;
}
