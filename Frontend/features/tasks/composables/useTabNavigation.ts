import { ref, computed, watch, type Component } from 'vue';

/**
 * Gerencia navegação entre abas (pergaminhos empilhados)
 * com suporte a teclado (Arrow Left/Right) e persistência em sessionStorage.
 */

export interface TabConfig {
  id: string;
  label: string;
  icon: string;
  component: Component;
}

export function useTabNavigation(initialTabs: TabConfig[]) {
  const tabsList = ref<TabConfig[]>(initialTabs);
  const activeTab = ref<string>(initialTabs[0]?.id || 'editar');

  const STORAGE_KEY = 'zoomed-active-tab';

  const initializeFromStorage = () => {
    if (typeof window !== 'undefined') {
      const stored = sessionStorage.getItem(STORAGE_KEY);
      if (stored && tabsList.value.some((t) => t.id === stored)) {
        activeTab.value = stored;
      } else if (tabsList.value[0]) {
        activeTab.value = tabsList.value[0].id;
      }
    }
  };

  watch(activeTab, (newActiveTab) => {
    if (typeof window !== 'undefined') {
      sessionStorage.setItem(STORAGE_KEY, newActiveTab);
    }
  });

  const setActiveTab = (tabId: string) => {
    if (tabsList.value.some((t) => t.id === tabId)) {
      activeTab.value = tabId;
    } else if (tabsList.value[0]) {
      activeTab.value = tabsList.value[0].id;
    }
  };

  const nextTab = () => {
    const list = tabsList.value;
    if (!list.length) return;
    const currentIndex = list.findIndex((t) => t.id === activeTab.value);
    const nextIndex = currentIndex < 0 ? 0 : (currentIndex + 1) % list.length;
    activeTab.value = list[nextIndex]!.id;
  };

  const prevTab = () => {
    const list = tabsList.value;
    if (!list.length) return;
    const currentIndex = list.findIndex((t) => t.id === activeTab.value);
    const prevIndex =
      currentIndex < 0 ? list.length - 1 : (currentIndex - 1 + list.length) % list.length;
    activeTab.value = list[prevIndex]!.id;
  };

  const getNextTabLabel = computed(() => {
    const list = tabsList.value;
    if (!list.length) return '';
    const currentIndex = list.findIndex((t) => t.id === activeTab.value);
    const nextIndex = currentIndex < 0 ? 0 : (currentIndex + 1) % list.length;
    return list[nextIndex]?.label || '';
  });

  const getActiveTabIndex = computed(() => {
    return tabsList.value.findIndex((t) => t.id === activeTab.value);
  });

  const isTabActive = (tabId: string): boolean => {
    return activeTab.value === tabId;
  };

  return {
    activeTab,
    tabs: tabsList,
    setActiveTab,
    nextTab,
    prevTab,
    getNextTabLabel,
    getActiveTabIndex,
    isTabActive,
    initializeFromStorage,
  };
}
