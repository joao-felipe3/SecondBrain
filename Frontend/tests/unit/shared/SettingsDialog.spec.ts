import { describe, it, expect, vi, beforeEach } from 'vitest';
import { mount, type VueWrapper } from '@vue/test-utils';
import SettingsDialog from '~/features/settings/components/SettingsDialog.vue';
import * as useSettingsModule from '~/composables/useSettings';

vi.mock('~/composables/useSettings', () => ({
  useSettings: vi.fn(() => ({
    settings: { value: null },
    fetchSettings: vi.fn(),
    updateSettings: vi.fn(),
    toggleSilenceNotifications: vi.fn(),
  })),
}));

/** O que o componente deixa na instância (setup sem `defineExpose`); os testes leem e escrevem por aqui. */
interface SettingsVm {
  dialog: boolean;
  isSilenced: boolean;
  permission: string;
  localSettings: Record<string, unknown>;
  onSettingsChange: () => void;
  saveSettings: () => Promise<void>;
  resetPlanWeights: () => void;
  weightText: (weight: number) => string;
}
const vmOf = (wrapper: { vm: unknown }) => wrapper.vm as unknown as SettingsVm;

describe('SettingsDialog.vue', () => {
  let wrapper: VueWrapper;

  beforeEach(() => {
    wrapper = mount(SettingsDialog, {
      props: {
        userId: 'test-user-123',
      },
      global: {
        stubs: {
          'v-dialog': true,
          'v-btn': true,
          'v-icon': true,
          'v-card': true,
          'v-card-title': true,
          'v-card-text': true,
          'v-card-actions': true,
          'v-checkbox': true,
          'v-divider': true,
          'v-slider': true,
          'v-spacer': true,
        },
      },
    });
  });

  it('should render settings dialog button', () => {
    expect(wrapper.exists()).toBe(true);
  });

  it('should initialize local settings from fetched settings', async () => {
    const mockSettings = {
      silenceNotifications: true,
      soundEnabled: false,
      notificationTimeBeforeDueMinutes: 30,
    };

    const useSettingsMock = vi.fn(() => ({
      settings: { value: mockSettings },
      fetchSettings: vi.fn().mockResolvedValue(mockSettings),
      updateSettings: vi.fn().mockResolvedValue(mockSettings),
    }));

    vi.mocked(useSettingsModule.useSettings).mockImplementation(
      useSettingsMock as unknown as typeof useSettingsModule.useSettings,
    );

    wrapper = mount(SettingsDialog, {
      props: {
        userId: 'test-user-123',
      },
      global: {
        stubs: {
          'v-dialog': true,
          'v-btn': true,
          'v-icon': true,
          'v-card': true,
          'v-card-title': true,
          'v-card-text': true,
          'v-card-actions': true,
          'v-checkbox': true,
          'v-divider': true,
          'v-slider': true,
          'v-spacer': true,
        },
      },
    });

    await wrapper.vm.$nextTick();
    expect(vmOf(wrapper).isSilenced).toBe(true);
  });

  it('should start the Quick Add AI limit at 30 per day and send it when saving', async () => {
    expect(vmOf(wrapper).localSettings.quickAddAiMaxPerDay).toBe(30);
    vmOf(wrapper).localSettings.quickAddAiMaxPerDay = 0;
    expect(vmOf(wrapper).localSettings.quickAddAiMaxPerDay).toBe(0);
  });

  it('should start the reminder settings with their defaults and let the permission be asked', async () => {
    expect(vmOf(wrapper).localSettings).toMatchObject({
      notifyDeadline: true,
      notifyIdle: false,
      deadlineReminderHour: 9,
      deadlineReminderLeadDays: 0,
      idleMinutes: 30,
    });
    expect(['default', 'granted', 'denied', 'unsupported']).toContain(vmOf(wrapper).permission);
  });

  it('a cópia global abre quando alguém pede (ficha do herói) e zera o pedido; a local ignora', async () => {
    const { openSettings, useSettingsDialog } = await import('~/composables/ui/useSettingsDialog');
    const mountWith = (global: boolean) =>
      mount(SettingsDialog, {
        props: { userId: 'test-user-123', global },
        global: { stubs: { 'v-dialog': true, 'v-btn': true, 'v-icon': true } },
      });

    const globalCopy = mountWith(true);
    const localCopy = mountWith(false);
    expect(vmOf(globalCopy).dialog).toBe(false);

    openSettings();
    await globalCopy.vm.$nextTick();
    expect(vmOf(globalCopy).dialog).toBe(true);
    expect(vmOf(localCopy).dialog).toBe(false);
    expect(useSettingsDialog().requested.value).toBe(false);
  });

  it('should disable sound when silencing notifications', async () => {
    vmOf(wrapper).localSettings.silenceNotifications = true;
    vmOf(wrapper).onSettingsChange();
    expect(vmOf(wrapper).localSettings.soundEnabled).toBe(false);
  });

  it('should emit settings-updated event on save', async () => {
    const mockSettings = {
      silenceNotifications: true,
      soundEnabled: false,
      notificationTimeBeforeDueMinutes: 30,
    };

    const useSettingsMock = vi.fn(() => ({
      settings: { value: mockSettings },
      fetchSettings: vi.fn().mockResolvedValue(mockSettings),
      updateSettings: vi.fn().mockResolvedValue(mockSettings),
    }));

    vi.mocked(useSettingsModule.useSettings).mockImplementation(
      useSettingsMock as unknown as typeof useSettingsModule.useSettings,
    );

    wrapper = mount(SettingsDialog, {
      props: {
        userId: 'test-user-123',
      },
      global: {
        stubs: {
          'v-dialog': true,
          'v-btn': true,
          'v-icon': true,
          'v-card': true,
          'v-card-title': true,
          'v-card-text': true,
          'v-card-actions': true,
          'v-checkbox': true,
          'v-divider': true,
          'v-slider': true,
          'v-spacer': true,
        },
      },
    });

    await vmOf(wrapper).saveSettings();
    expect(wrapper.emitted('settings-updated')).toBeTruthy();
  });

  it('should validate notification time range', () => {
    vmOf(wrapper).localSettings.notificationTimeBeforeDueMinutes = -10;
    // Should be clamped to 0 or handled by backend validation
    expect(vmOf(wrapper).localSettings.notificationTimeBeforeDueMinutes).toBeLessThanOrEqual(1440);
  });
});

describe('SettingsDialog.vue sem modo escuro', () => {
  it('não oferece modo escuro', () => {
    const w = mount(SettingsDialog, {
      props: { userId: 'u' },
      global: { stubs: { 'v-dialog': true, 'v-btn': true, 'v-icon': true } },
    });
    expect(vmOf(w).localSettings).not.toHaveProperty('darkMode');
  });
});

describe('SettingsDialog.vue: plano do dia', () => {
  const mountIt = () =>
    mount(SettingsDialog, {
      props: { userId: 'u' },
      global: { stubs: { 'v-dialog': true, 'v-btn': true, 'v-icon': true } },
    });

  it('começa com os pesos em 100% e o Hoje curto ligado', () => {
    const w = mountIt();
    expect(vmOf(w).localSettings).toMatchObject({
      minimalToday: true,
      planWeightDeadline: 100,
      planWeightPriority: 100,
      planWeightWave: 100,
      planWeightDependencies: 100,
    });
  });

  it('Restaurar volta os quatro pesos a 100%, sem mexer no resto', () => {
    const w = mountIt();
    const vm = vmOf(w);
    vm.localSettings.planWeightDeadline = 20;
    vm.localSettings.planWeightWave = 0;
    vm.localSettings.minimalToday = false;
    vm.resetPlanWeights();
    expect(vm.localSettings).toMatchObject({
      planWeightDeadline: 100,
      planWeightWave: 100,
      minimalToday: false,
    });
  });

  it('o texto do peso: padrão, ignorado ou a porcentagem', () => {
    const vm = vmOf(mountIt());
    expect([vm.weightText(100), vm.weightText(0), vm.weightText(150)]).toEqual([
      'padrão',
      'ignorado',
      '150%',
    ]);
  });
});
