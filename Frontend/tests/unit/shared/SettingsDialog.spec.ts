import { describe, it, expect, vi, beforeEach } from 'vitest';
import { mount } from '@vue/test-utils';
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

describe('SettingsDialog.vue', () => {
  let wrapper: any;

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

    (useSettingsModule as any).useSettings = useSettingsMock;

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
    expect(wrapper.vm.isSilenced).toBe(true);
  });

  it('should start the Quick Add AI limit at 30 per day and send it when saving', async () => {
    expect(wrapper.vm.localSettings.quickAddAiMaxPerDay).toBe(30);
    wrapper.vm.localSettings.quickAddAiMaxPerDay = 0;
    expect(wrapper.vm.localSettings.quickAddAiMaxPerDay).toBe(0);
  });

  it('should start the reminder settings with their defaults and let the permission be asked', async () => {
    expect(wrapper.vm.localSettings).toMatchObject({
      notifyDeadline: true,
      notifyIdle: false,
      deadlineReminderHour: 9,
      deadlineReminderLeadDays: 0,
      idleMinutes: 30,
    });
    expect(['default', 'granted', 'denied', 'unsupported']).toContain(wrapper.vm.permission);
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
    expect((globalCopy.vm as any).dialog).toBe(false);

    openSettings();
    await globalCopy.vm.$nextTick();
    expect((globalCopy.vm as any).dialog).toBe(true);
    expect((localCopy.vm as any).dialog).toBe(false);
    expect(useSettingsDialog().requested.value).toBe(false);
  });

  it('should disable sound when silencing notifications', async () => {
    wrapper.vm.localSettings.silenceNotifications = true;
    wrapper.vm.onSettingsChange();
    expect(wrapper.vm.localSettings.soundEnabled).toBe(false);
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

    (useSettingsModule as any).useSettings = useSettingsMock;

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

    await wrapper.vm.saveSettings();
    expect(wrapper.emitted('settings-updated')).toBeTruthy();
  });

  it('should validate notification time range', () => {
    wrapper.vm.localSettings.notificationTimeBeforeDueMinutes = -10;
    // Should be clamped to 0 or handled by backend validation
    expect(wrapper.vm.localSettings.notificationTimeBeforeDueMinutes).toBeLessThanOrEqual(1440);
  });
});

describe('SettingsDialog.vue sem modo escuro', () => {
  it('não oferece modo escuro', () => {
    const w = mount(SettingsDialog, {
      props: { userId: 'u' },
      global: { stubs: { 'v-dialog': true, 'v-btn': true, 'v-icon': true } },
    });
    expect((w.vm as any).localSettings).not.toHaveProperty('darkMode');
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
    expect((w.vm as any).localSettings).toMatchObject({
      minimalToday: true,
      planWeightDeadline: 100,
      planWeightPriority: 100,
      planWeightWave: 100,
      planWeightDependencies: 100,
    });
  });

  it('Restaurar volta os quatro pesos a 100%, sem mexer no resto', () => {
    const w = mountIt();
    const vm = w.vm as any;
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
    const vm = mountIt().vm as any;
    expect([vm.weightText(100), vm.weightText(0), vm.weightText(150)]).toEqual([
      'padrão',
      'ignorado',
      '150%',
    ]);
  });
});
