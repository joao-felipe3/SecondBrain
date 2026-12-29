import { mount, flushPromises } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  CampaignMilestoneId,
  CampaignProgressView,
} from '~/features/adventure/composables/useCampaignProgress';
import CityPlazaScene from '~/features/city/components/CityPlazaScene.vue';
import GuildCityDoorPortal from '~/features/hall/components/GuildCityDoorPortal.vue';
import { cityLightPeriodForHour } from '~/features/city/cityLight';

const campaignMock = vi.hoisted(() => ({
  progress: {
    regions: [] as CampaignProgressView['regions'],
    milestones: [] as CampaignMilestoneId[],
  },
  isLoading: false,
  hasError: false,
  load: vi.fn(),
}));

vi.mock('~/features/adventure/composables/useCampaignProgress', async () => {
  const { ref } = await import('vue');
  return {
    useCampaignProgress: () => ({
      progress: ref(campaignMock.progress),
      isLoading: ref(campaignMock.isLoading),
      hasError: ref(campaignMock.hasError),
      load: campaignMock.load,
    }),
  };
});

const stubs = {
  NuxtLink: {
    template: '<a :href="to"><slot /></a>',
    props: ['to'],
  },
  GuildPuppetCanvas: true,
};

function resetCampaignMock() {
  campaignMock.progress = { regions: [], milestones: [] };
  campaignMock.isLoading = false;
  campaignMock.hasError = false;
  campaignMock.load.mockClear();
}

describe('praça central de Athenodora', () => {
  beforeEach(resetCampaignMock);
  it('altera a iluminação por período do dia local', () => {
    expect([5, 6, 8, 9, 16, 17, 19, 20, 0, 23].map(cityLightPeriodForHour)).toEqual([
      'night',
      'dawn',
      'dawn',
      'day',
      'day',
      'dusk',
      'dusk',
      'night',
      'night',
      'night',
    ]);
  });

  it('oferece retorno à Guilda e ao mapa acessível, com a cena carregada sob demanda', () => {
    const scene = mount(CityPlazaScene, { global: { stubs } });

    try {
      expect(scene.get('h1').text()).toBe('Praça Central');
      expect(scene.get('img').attributes('loading')).toBe('lazy');
      expect(scene.get('img').attributes('src')).toBe('/imagens/city/plaza.webp');
      expect(scene.get('img').attributes('srcset')).toContain('/imagens/city/plaza-mobile.webp');
      expect(scene.get('img').attributes('alt')).toContain('perspectiva 2.5D');
      expect(scene.get('.guild-access').attributes('href')).toBe('/');
      expect(scene.get('.plaza-action[href="/"]').text()).toContain('Voltar à Guilda');
      expect(scene.get('a[href="/city"]').text()).toContain('Ver mapa e lista de lugares');
      expect(scene.get('a[href="/chronicles"]').text()).toContain('Portão');
    } finally {
      scene.unmount();
    }
  });

  it('mostra apenas regiões alcançadas e os marcos devolvidos pelo servidor', () => {
    campaignMock.progress = {
      regions: [
        { id: 'forest', status: 'completed' },
        { id: 'mines', status: 'active' },
      ],
      milestones: ['orvalho-salva'],
    };
    const scene = mount(CityPlazaScene, { global: { stubs } });

    try {
      const markers = scene.get('[aria-labelledby="campaign-progress-title"]');
      expect(markers.text()).toContain('Floresta');
      expect(markers.text()).toContain('Minas');
      expect(markers.text()).toContain('Orvalho salva');
      expect(markers.text()).not.toContain('Pântano');
      expect(scene.find('[aria-current="step"]').text()).toContain('Em andamento');
    } finally {
      scene.unmount();
    }
  });

  it('expõe falha e ação de nova tentativa ao não carregar os marcos', async () => {
    campaignMock.hasError = true;
    const scene = mount(CityPlazaScene, { global: { stubs } });

    try {
      const alert = scene.get('[role="alert"]');
      expect(alert.text()).toContain('Não foi possível carregar');
      expect(campaignMock.load).toHaveBeenCalledOnce();
      await alert.get('button').trigger('click');
      expect(campaignMock.load).toHaveBeenCalledTimes(2);
    } finally {
      scene.unmount();
    }
  });

  it('apresenta a praça em até três passos e permite pular na primeira visita', async () => {
    localStorage.removeItem('secondbrain.city.plaza-intro-seen');
    const scene = mount(CityPlazaScene, { global: { stubs } });

    try {
      await flushPromises();
      expect(scene.get('[role="dialog"]').text()).toContain('1 de 3');
      await scene.get('button').trigger('click');
      expect(localStorage.getItem('secondbrain.city.plaza-intro-seen')).toBe('true');
      expect(scene.find('[role="dialog"]').exists()).toBe(false);
    } finally {
      scene.unmount();
      localStorage.removeItem('secondbrain.city.plaza-intro-seen');
    }
  });

  it('expõe uma porta acessível para abrir a praça no Saguão', () => {
    const portal = mount(GuildCityDoorPortal);
    const door = portal.get('button');

    expect(door.attributes('aria-label')).toContain('Praça Central');
    door.trigger('click');
    expect(portal.emitted('click')).toHaveLength(1);
  });
});
