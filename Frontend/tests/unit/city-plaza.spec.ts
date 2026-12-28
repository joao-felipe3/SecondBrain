import { mount, flushPromises } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import CityPlazaScene from '~/features/city/components/CityPlazaScene.vue';
import GuildCityDoorPortal from '~/features/hall/components/GuildCityDoorPortal.vue';
import { cityLightPeriodForHour } from '~/features/city/cityLight';

const stubs = {
  NuxtLink: {
    template: '<a :href="to"><slot /></a>',
    props: ['to'],
  },
  GuildPuppetCanvas: true,
};

describe('praça central de Athenodora', () => {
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
      expect(scene.get('img').attributes('src')).toContain('city-plaza-gemini-02');
      expect(scene.get('img').attributes('alt')).toContain('perspectiva 2.5D');
      expect(scene.get('a[href="/"]').text()).toContain('Voltar à Guilda');
      expect(scene.get('a[href="/city"]').text()).toContain('Ver mapa e lista de lugares');
      expect(scene.get('a[href="/chronicles"]').text()).toContain('Portão');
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
