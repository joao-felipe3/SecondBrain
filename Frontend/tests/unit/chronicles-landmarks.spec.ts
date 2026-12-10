import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import { GUILD_ROOMS, roomOfShortcut } from '../../composables/ui/useRoomNav';
import ProjectLandmarks from '../../features/projects/components/ProjectLandmarks.vue';

describe('Landmarks, RoomNav Alt+7 & Chronicles (Fase 10, Fatia 6)', () => {
  it('registers /chronicles in GUILD_ROOMS and maps Alt+7 shortcut', () => {
    const chroniclesRoom = GUILD_ROOMS.find((r) => r.id === 'chronicles');
    expect(chroniclesRoom?.path).toBe('/chronicles');

    const shortcut = roomOfShortcut({
      key: '7',
      altKey: true,
      ctrlKey: false,
      metaKey: false,
      shiftKey: false,
    });
    expect(shortcut?.path).toBe('/chronicles');
  });

  it('renders 4 Acts in journey mode and 3 Acts in training-arc mode', () => {
    const journey = mount(ProjectLandmarks, {
      props: { narrativeMode: 'journey', donePct: 50 },
    });
    expect(journey.text()).toContain('Jornada (4 Atos)');
    expect(journey.text()).toContain('Chamado');
    expect(journey.text()).toContain('Resultado');
    expect(journey.findAll('.landmark-step')).toHaveLength(4);

    const training = mount(ProjectLandmarks, {
      props: { narrativeMode: 'training-arc', donePct: 40 },
    });
    expect(training.text()).toContain('Arco de Treino (3 Atos)');
    expect(training.text()).toContain('Base');
    expect(training.text()).toContain('Prova com Boss Gate');
    expect(training.findAll('.landmark-step')).toHaveLength(3);
  });
});
