import { mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  resetPushNotificationsState,
  usePushNotifications,
} from '../../composables/usePushNotifications';
import { DEFAULT_SETTINGS } from '../../composables/useSettings';
import TaskThreatBadge from '../../features/rpg/components/TaskThreatBadge.vue';

describe('usePushNotifications, Settings & TaskThreatBadge (Fase 10, Fatia 4)', () => {
  beforeEach(() => {
    resetPushNotificationsState();
    vi.restoreAllMocks();
  });

  it('keeps push and roguelite opt-in by default in DEFAULT_SETTINGS', () => {
    expect(DEFAULT_SETTINGS.pushNotificationsEnabled).toBe(false);
    expect(DEFAULT_SETTINGS.quietHoursUseRoutineSleep).toBe(true);
    expect(DEFAULT_SETTINGS.rogueliteEnabled).toBe(false);
  });

  it('falls back safely when Push API is unavailable in test/browser', async () => {
    const { enablePushNotifications } = usePushNotifications();
    const res = await enablePushNotifications();
    expect(res.ok).toBe(false);
    expect(res.fallback).toBe(true);
  });

  it('renders Threat_Level fury badge only for open non-upkeep tasks with < 24h deadline', () => {
    const soon = new Date(Date.now() + 6 * 3_600_000).toISOString();
    const furious = mount(TaskThreatBadge, {
      props: { dueDate: soon, status: 'pending', kind: 'quest' },
    });
    expect(furious.text()).toContain('Fúria');

    const upkeep = mount(TaskThreatBadge, {
      props: { dueDate: soon, status: 'pending', kind: 'upkeep' },
    });
    expect(upkeep.text()).toBe('');

    const completed = mount(TaskThreatBadge, {
      props: { dueDate: soon, status: 'completed', kind: 'quest' },
    });
    expect(completed.text()).toBe('');
  });
});
