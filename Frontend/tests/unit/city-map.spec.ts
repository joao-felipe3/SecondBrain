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
  it('oferece caminhos diretos, por teclado, para os lugares abertos da Guilda', () => {
    const map = mount(CityMap, { props: { gameOn: true }, global: { stubs } });
    const paths = map.findAll('a').map((link) => link.attributes('href'));

    expect(map.get('h1').text()).toContain('Athenodora');
    expect(paths).toEqual([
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
    expect(map.findAll('a').every((link) => link.element.tagName === 'A')).toBe(true);
  });

  it('mostra o Portão aberto e construções sem links, botões mortos ou datas prometidas', () => {
    const map = mount(CityMap, { props: { gameOn: true }, global: { stubs } });
    const buildings = map.findAll('[data-place-state="construction"]');

    expect(buildings).toHaveLength(4);
    expect(buildings.every((building) => !building.find('a, button').exists())).toBe(true);
    expect(map.get('a[href="/city/plaza"]').text()).toContain('Praça Central');
    const gate = map.findAll('[data-place-state="open"]').find((el) => el.text().includes('Portão'));
    expect(gate?.attributes('href')).toBe('/chronicles');
    expect(gate?.text()).toContain('Leva ao Salão de Crônicas');
    expect(map.text()).toContain('Em construção');
    expect(map.text()).not.toMatch(/\b20\d{2}\b/);
  });

  it('oculta destinos desativados com a gamificação desligada', () => {
    const map = mount(CityMap, { props: { gameOn: false }, global: { stubs } });
    expect(map.findAll('a').map((link) => link.attributes('href'))).not.toContain('/shop');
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
