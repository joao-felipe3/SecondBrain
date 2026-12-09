// Materiais do projeto (PDFs de aula, provas antigas): o servidor extrai o texto; a IA usa os trechos ao gerar a WBS.
import { ref } from 'vue';
import { apiErrorMessage, apiRequest } from '~/composables/api/http';

export type MaterialKind = 'aula' | 'prova' | 'outro';

/** O que o servidor colocou no prompt de uma etapa (arquivos, páginas e tópicos das provas). */
export interface MaterialsUsed {
  sources: { material: string; kind: MaterialKind; page: number; url?: string }[];
  topics: { name: string; count: number }[];
}

export interface ProjectMaterialView {
  _id: string;
  name: string;
  kind: MaterialKind;
  origin?: 'upload' | 'web';
  sourceUrl?: string;
  sizeBytes: number;
  status: 'indexado' | 'erro';
  error?: string;
  pages: number;
  chunks: number;
  /** Só provas, depois da primeira geração */
  topics?: { name: string; count?: number }[];
}

export const MAX_MATERIAL_BYTES = 15 * 1024 * 1024;
const ACCEPTED = /\.(pdf|txt|md)$/i;

export function useProjectMaterials(getProjectId: () => string) {
  const materials = ref<ProjectMaterialView[]>([]);
  const uploading = ref(false);
  const error = ref('');

  const base = () => `/projects/${getProjectId()}/materials`;

  async function load() {
    if (!getProjectId()) return;
    try {
      materials.value = await apiRequest<ProjectMaterialView[]>(base());
    } catch (e) {
      error.value = apiErrorMessage(e, 'Não foi possível carregar os materiais.');
    }
  }

  /** Valida no cliente antes de gastar upload; o servidor valida de novo. */
  function rejectionFor(file: File): string | null {
    if (!ACCEPTED.test(file.name)) return `${file.name}: envie PDF, TXT ou MD.`;
    if (file.size > MAX_MATERIAL_BYTES) return `${file.name}: acima de 15 MB.`;
    return null;
  }

  async function upload(files: File[], kind: MaterialKind) {
    error.value = '';
    uploading.value = true;
    try {
      for (const file of files) {
        const problem = rejectionFor(file);
        if (problem) {
          error.value = problem;
          continue;
        }
        const body = new FormData();
        body.append('kind', kind);
        body.append('file', file);
        try {
          const created = await apiRequest<ProjectMaterialView>(base(), { method: 'POST', body });
          materials.value = [...materials.value, created];
        } catch (e) {
          error.value = apiErrorMessage(e, `Não foi possível enviar ${file.name}.`);
        }
      }
    } finally {
      uploading.value = false;
    }
  }

  async function remove(id: string) {
    try {
      await apiRequest(`${base()}/${id}`, { method: 'DELETE' });
      materials.value = materials.value.filter((m) => m._id !== id);
    } catch (e) {
      error.value = apiErrorMessage(e, 'Não foi possível remover o material.');
    }
  }

  return { materials, uploading, error, load, upload, remove, rejectionFor };
}
