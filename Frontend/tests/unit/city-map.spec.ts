import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { mount } from '@vue/test-utils';
import { afterEach, describe, expect, it } from 'vitest';
import { reactive } from 'vue';
import { routeLocationKey } from 'vue-router';
import { enterFocusMode, exitFocusMode } from '~/composables/ui/useFocusMode';
import CityMap from '~/features/city/components/CityMap.vue';
import CityMapAccess from '~/features/city/components/CityMapAccess.vue';

const root = process.cwd();

const stubs = {
  NuxtLink: {
    template: '<a :href="to"><slot /></a>',
    props: ['to'],
  },
};

describe('mapa de Athenodora', () => {
  it('renderiza o mapa isométrico ilustrado com pinos clicáveis e lista acessível completa', () => {
    const map = mount(CityMap, { props: { gameOn: true }, global: { stubs } });

    try {
      expect(map.get('h1').text()).toContain('Athenodora');

      const art = map.get('.city-map-art');
      expect(art.attributes('loading')).toBe('lazy');
      expect(art.attributes('src')).toBe('/imagens/city/athenodora-map.webp');
      expect(art.attributes('srcset')).toContain('/imagens/city/athenodora-map-mobile.webp');

      const mapOpenPins = map.findAll('[data-map-pin="true"][data-place-state="open"]');
      expect(mapOpenPins.every((pin) => pin.element.tagName === 'A')).toBe(true);
      expect(mapOpenPins.map((pin) => pin.attributes('href'))).toEqual([
        '/chronicles',
        '/projects',
        '/calendar',
        '/tasks',
        '/',
        '/day',
        '/evolution',
        '/shop',
        '/city/plaza',
      ]);

      const directory = map.get('[data-city-directory="true"]');
      const directoryPaths = directory.findAll('a').map((link) => link.attributes('href'));
      expect(directoryPaths).toEqual([
        '/',
        '/tasks',
        '/projects',
        '/calendar',
        '/shop',
        '/day',
        '/chronicles',
        '/evolution',
        '/city/plaza',
        '/chronicles',
      ]);
      expect(directory.findAll('a').every((link) => link.element.tagName === 'A')).toBe(true);
    } finally {
      map.unmount();
    }
  });

  it('mostra o Portão aberto e construções sem links, botões mortos ou datas prometidas', () => {
    const map = mount(CityMap, { props: { gameOn: true }, global: { stubs } });

    try {
      const mapConstructions = map.findAll('[data-map-pin="true"][data-place-state="construction"]');
      const directoryConstructions = map
        .get('[data-city-directory="true"]')
        .findAll('[data-place-state="construction"]');

      expect(mapConstructions).toHaveLength(4);
      expect(directoryConstructions).toHaveLength(4);
      expect(
        [...mapConstructions, ...directoryConstructions].every(
          (building) => !building.find('a, button').exists(),
        ),
      ).toBe(true);

      const directory = map.get('[data-city-directory="true"]');
      expect(directory.get('a[href="/city/plaza"]').text()).toContain('Praça Central');
      const gate = directory
        .findAll('[data-place-state="open"]')
        .find((el) => el.text().includes('Portão'));
      expect(gate?.attributes('href')).toBe('/chronicles');
      expect(gate?.text()).toContain('Leva ao Salão de Crônicas');
      expect(map.text()).toContain('Em construção');
      expect(map.text()).not.toMatch(/\b20\d{2}\b/);
    } finally {
      map.unmount();
    }
  });

  it('oculta destinos desativados com a gamificação desligada e permite alternar para só lista', async () => {
    const map = mount(CityMap, { props: { gameOn: false }, global: { stubs } });

    try {
      expect(map.findAll('a').map((link) => link.attributes('href'))).not.toContain('/shop');
      expect(map.find('[data-place-id="shop"]').exists()).toBe(false);

      await map.get('.city-view-toggle').trigger('click');
      expect(map.find('.city-map-atlas').exists()).toBe(false);
      expect(map.get('[data-city-directory="true"]').findAll('a')).toHaveLength(9);
    } finally {
      map.unmount();
    }
  });

  afterEach(() => {
    exitFocusMode();
  });

  it('monta um acesso global ao mapa, mantém no shell e oculta no Modo Foco', async () => {
    const access = mount(CityMapAccess, { global: { stubs } });
    const link = access.get('a');

    expect(link.attributes('href')).toBe('/city');
    expect(link.attributes('aria-label')).toBe('Abrir mapa de Athenodora');
    expect(readFileSync(join(root, 'app.vue'), 'utf8')).toContain('<CityMapAccess />');

    enterFocusMode();
    await access.vm.$nextTick();
    expect(access.find('a').exists()).toBe(false);

    exitFocusMode();
    await access.vm.$nextTick();
    expect(access.find('a').exists()).toBe(true);
    access.unmount();

    const currentRoute = reactive({ path: '/city' });
    const onCity = mount(CityMapAccess, {
      global: { stubs, provide: { [routeLocationKey as symbol]: currentRoute } },
    });
    expect(onCity.find('a').exists()).toBe(false);
    currentRoute.path = '/city/plaza';
    await onCity.vm.$nextTick();
    expect(onCity.find('a').exists()).toBe(true);
    onCity.unmount();
  });
});
