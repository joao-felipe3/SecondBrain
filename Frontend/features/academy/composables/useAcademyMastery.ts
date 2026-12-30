import { ref, type Ref } from 'vue';
import { useApiFetch } from '~/composables/useApiFetch';
import type {
  MarkdownExportPayload,
  ProficiencyAssessment,
  TrackProgress,
} from '../academy-mastery.types';

function triggerMarkdownDownload(filename: string, markdown: string) {
  if (typeof document === 'undefined' || typeof URL === 'undefined') return;
  const blob = new Blob([`\uFEFF${markdown}`], { type: 'text/markdown;charset=utf-8' });
  const href = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = href;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(href);
}

export function useAcademyMastery() {
  const { get, post } = useApiFetch();

  const progress = ref<TrackProgress | null>(null);
  const assessment = ref<ProficiencyAssessment | null>(null);
  const loading = ref(false);
  const assessing = ref(false);
  const exporting = ref(false);
  const notice = ref<string | null>(null);
  const error = ref<string | null>(null);

  async function runAction<T>(
    flag: Ref<boolean>,
    fallbackMessage: string,
    fn: () => Promise<T>,
  ): Promise<T | null> {
    flag.value = true;
    error.value = null;
    try {
      return await fn();
    } catch (err) {
      error.value = err instanceof Error ? err.message : fallbackMessage;
      return null;
    } finally {
      flag.value = false;
    }
  }

  function loadProgress(trackId: string) {
    return runAction(loading, 'Não foi possível carregar o painel de progresso.', async () => {
      const res = await get<TrackProgress>(`/academy/tracks/${trackId}/progress`);
      progress.value = res;
      return res;
    });
  }

  function assessProficiency(trackId: string) {
    notice.value = null;
    return runAction(assessing, 'Não foi possível estimar a proficiência agora.', async () => {
      const res = await post<ProficiencyAssessment>(`/academy/tracks/${trackId}/progress/assess`);
      assessment.value = res;
      if (res.fallbackReason) notice.value = res.fallbackReason;
      return res;
    });
  }

  function exportTrackMarkdown(trackId: string) {
    notice.value = null;
    return runAction(exporting, 'Não foi possível exportar a trilha em Markdown.', async () => {
      const res = await get<MarkdownExportPayload>(`/academy/tracks/${trackId}/export/markdown`);
      triggerMarkdownDownload(res.filename, res.markdown);
      notice.value = `Arquivo ${res.filename} exportado em Markdown.`;
      return res;
    });
  }

  function exportAllMarkdown() {
    notice.value = null;
    return runAction(exporting, 'Não foi possível exportar toda a Academia.', async () => {
      const res = await get<MarkdownExportPayload>('/academy/export/markdown');
      triggerMarkdownDownload(res.filename, res.markdown);
      notice.value = `Exportação completa salva em ${res.filename} (${res.trackCount} trilha(s)).`;
      return res;
    });
  }

  return {
    progress,
    assessment,
    loading,
    assessing,
    exporting,
    notice,
    error,
    loadProgress,
    assessProficiency,
    exportTrackMarkdown,
    exportAllMarkdown,
  };
}
