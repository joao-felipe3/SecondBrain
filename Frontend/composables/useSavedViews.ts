// Visões salvas do mural: as de fábrica mais as do usuário, que moram nas configurações (`savedViews`).
import { computed } from 'vue';
import { askConfirm } from '~/composables/ui/useConfirm';
import { notify } from '~/composables/ui/useNotice';
import { useSettings } from '~/composables/useSettings';
import { getUserId } from '~/composables/utils/userId';
import {
  FACTORY_VIEWS,
  MAX_SAVED_VIEWS,
  isFactoryView,
  makeView,
  validateViewName,
  withRenamedView,
  withView,
  withoutView,
  type SavedView,
} from '~/composables/utils/savedViews';
import type { TaskFilters, TaskSort } from '~/composables/utils/taskFilters';

export function useSavedViews() {
  const { effective, ensureSettings, updateSettings } = useSettings();

  const userViews = computed<SavedView[]>(() => (effective.value.savedViews ?? []) as SavedView[]);
  const allViews = computed<SavedView[]>(() => [...FACTORY_VIEWS, ...userViews.value]);

  /** Grava a lista nova; devolve a mensagem de erro, ou `null` se deu certo. */
  async function persist(next: SavedView[]): Promise<string | null> {
    try {
      await updateSettings(getUserId(), { savedViews: next });
      return null;
    } catch {
      notify('Não foi possível salvar as visões. Tente de novo.', 'error');
      return 'Não foi possível salvar as visões.';
    }
  }

  async function saveCurrent(
    name: string,
    filters: TaskFilters,
    sort: TaskSort,
  ): Promise<string | null> {
    const invalid = validateViewName(name, userViews.value);
    if (invalid) return invalid;
    if (userViews.value.length >= MAX_SAVED_VIEWS)
      return `Você já tem ${MAX_SAVED_VIEWS} visões; apague uma antes.`;
    return persist(withView(userViews.value, makeView(name, filters, sort)));
  }

  async function rename(id: string, name: string): Promise<string | null> {
    if (isFactoryView(id)) return 'As visões de fábrica não podem ser renomeadas.';
    const invalid = validateViewName(name, userViews.value, id);
    if (invalid) return invalid;
    return persist(withRenamedView(userViews.value, id, name));
  }

  async function remove(id: string): Promise<string | null> {
    if (isFactoryView(id)) return 'As visões de fábrica não podem ser apagadas.';
    const view = userViews.value.find((v) => v.id === id);
    if (!view) return null;
    const ok = await askConfirm({
      title: 'Apagar a visão?',
      message: `A visão “${view.name}” será apagada.`,
      confirmText: 'Apagar',
      danger: true,
    });
    if (!ok) return null;
    return persist(withoutView(userViews.value, id));
  }

  return { userViews, allViews, ensureSettings, saveCurrent, rename, remove };
}
