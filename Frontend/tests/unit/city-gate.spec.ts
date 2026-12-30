import { mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AdventureView } from '~/features/adventure/composables/useAdventure';
import type {
  CampaignMilestoneId,
  CampaignProgressView,
} from '~/features/adventure/composables/useCampaignProgress';
import CityGateScene from '~/features/city/components/CityGateScene.vue';

const progressMock = vi.hoisted(() => ({
  progress: {
    regions: [] as CampaignProgressView['regions'],
    milestones: [] as CampaignMilestoneId[],
  },
  isLoading: false,
  hasError: false,
  load: vi.fn(),
}));

const adventureMock = vi.hoisted(() => ({
  view: null as AdventureView | null,
  busy: false,
  load: vi.fn(),
  travel: vi.fn(),
}));

vi.mock('~/features/adventure/composables/useCampaignProgress', async () => {
  const { ref } = await import('vue');
  return {
    useCampaignProgress: () => ({
      progress: ref(progressMock.progress),
      isLoading: ref(progressMock.isLoading),
      hasError: ref(progressMock.hasError),
      load: progressMock.load,
    }),
  };
});

vi.mock('~/features/adventure/composables/useAdventure', async () => {
  const { ref } = await import('vue');
  return {
    useAdventure: () => ({
      view: ref(adventureMock.view),
      busy: ref(adventureMock.busy),
      load: adventureMock.load,
      travel: adventureMock.travel,
    }),
  };
});

const stubs = {
  NuxtLink: {
    template: '<a :href="to"><slot /></a>',
    props: ['to'],
  },
  CampaignMap: {
    template: '<div data-campaign-map :data-region="region" />',
    props: ['region', 'maxZoom'],
  },
  AdventureMap: {
    template: '<div data-adventure-map />',
    props: ['view'],
  },
  AdventurePlaces: {
    template: '<div data-adventure-places />',
  },
  DestinyMap: {
    template: '<div data-destiny-map />',
    props: ['run', 'steps', 'title', 'bonds'],
  },
};

function makeAdventureView(overrides: Partial<AdventureView> = {}): AdventureView {
  return {
    region: 'mines',
    nextRegion: 'swamp',
    stock: 4,
    stockCap: 10,
    lampHelps: false,
    focusDone: 10,
    length: 12,
    herbs: 6,
    herbCap: 12,
    potions: 2,
    marks: ['nara', 'orvalho-salva'],
    bonds: { bram: 2, nara: 2, gloin: 1 },
    lampLit: false,
    stops: [{ focus: 1, title: 'Entrada' }],
    quest: null,
    camp: null,
    decision: null,
    ending: {
      id: 'mines-done',
      title: 'Forja silenciosa',
      relic: 'martelo',
      companions: ['bram', 'gloin'],
      lines: [],
    },
    ...overrides,
  };
}

describe('portão da cidade (/city/gate)', () => {
  beforeEach(() => {
    progressMock.progress = { regions: [], milestones: [] };
    progressMock.isLoading = false;
    progressMock.hasError = false;
    progressMock.load.mockClear();
    adventureMock.view = null;
    adventureMock.busy = false;
    adventureMock.load.mockClear();
    adventureMock.travel.mockClear();
  });

  it('mostra mapa da campanha, regiões alcançadas, trilha da região atual e destinos fora dos muros', async () => {
    progressMock.progress = {
      regions: [
        { id: 'forest', status: 'completed' },
        { id: 'mines', status: 'active' },
      ],
      milestones: ['orvalho-salva'],
    };
    adventureMock.view = makeAdventureView();

    const gate = mount(CityGateScene, { props: { gameOn: true }, global: { stubs } });

    try {
      expect(gate.get('h1').text()).toBe('Portão da Cidade');
      expect(progressMock.load).toHaveBeenCalledOnce();
      expect(adventureMock.load).toHaveBeenCalledOnce();
      expect(gate.get('[data-campaign-map]').attributes('data-region')).toBe('1');
      expect(gate.text()).toContain('Floresta');
      expect(gate.text()).toContain('Minas');
      expect(gate.text()).toContain('Orvalho salva');
      expect(gate.text()).not.toContain('Ruínas');
      expect(gate.find('[data-adventure-map]').exists()).toBe(true);
      expect(gate.find('[data-adventure-places]').exists()).toBe(true);

      await gate.get('.gate-destiny-open').trigger('click');
      expect(gate.find('[data-destiny-map]').exists()).toBe(true);

      const navLinks = gate.findAll('a').map((link) => link.attributes('href'));
      expect(navLinks).toEqual(['/city', '/']);
      expect(navLinks).not.toContain('/chronicles');
    } finally {
      gate.unmount();
    }
  });

  it('desenha a trilha com o herói, esconde o nome das regiões fechadas e abre o mapa da trilha', async () => {
    adventureMock.view = makeAdventureView({
      region: 'forest',
      nextRegion: null,
      focusDone: 3,
      length: 12,
    });
    const gate = mount(CityGateScene, { props: { gameOn: true }, global: { stubs } });

    try {
      expect(gate.findAll('.trail-stop')).toHaveLength(12);
      expect(gate.findAll('.trail-stop.is-done')).toHaveLength(3);
      expect(gate.get('.gate-trail-place').text()).toBe('Você está em: Entrada.');
      expect(gate.get('.gate-diary').text()).toContain('Entrada');
      expect(gate.findAll('.gate-diary li.is-blank')).toHaveLength(2);
      expect(gate.get('.gate-tally').text()).toContain('1 de 5');
      expect(gate.get('.gate-cta').text()).toContain('trecho 4');

      const medals = gate.findAll('.gate-road li');
      expect(medals).toHaveLength(5);
      expect(medals.filter((medal) => medal.classes().includes('is-open'))).toHaveLength(1);
      expect(gate.text()).not.toContain('Minas');

      const toggle = gate.get('.gate-trail-toggle');
      await toggle.trigger('click');
      expect(toggle.attributes('aria-expanded')).toBe('true');
      expect(gate.get('.gate-adventure-board').classes()).toContain('is-open');
    } finally {
      gate.unmount();
    }
  });

  it('permite avançar para a próxima região desbloqueada direto pelo Portão', async () => {
    adventureMock.view = makeAdventureView({ ending: null });
    const gate = mount(CityGateScene, { props: { gameOn: true }, global: { stubs } });

    try {
      const travelBtn = gate.findAll('button').find((btn) => btn.text().includes('Seguir para'));
      expect(travelBtn?.text()).toContain('o Pântano');
      await travelBtn!.trigger('click');
      expect(adventureMock.travel).toHaveBeenCalledOnce();
    } finally {
      gate.unmount();
    }
  });

  it('mostra aviso limpo sem chamar a campanha quando a gamificação está desligada', () => {
    const gate = mount(CityGateScene, { props: { gameOn: false }, global: { stubs } });

    try {
      expect(gate.text()).toContain('Expedições pausadas no modo minimalista');
      expect(progressMock.load).not.toHaveBeenCalled();
      expect(adventureMock.load).not.toHaveBeenCalled();
      expect(gate.find('[data-campaign-map]').exists()).toBe(false);
    } finally {
      gate.unmount();
    }
  });
});
