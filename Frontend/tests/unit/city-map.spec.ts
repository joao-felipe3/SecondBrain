import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { mount } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { reactive } from 'vue';
import { routeLocationKey } from 'vue-router';
import { enterFocusMode, exitFocusMode } from '~/composables/ui/useFocusMode';
import { resetPhoneLayout } from '~/composables/ui/usePhoneLayout';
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
  it('no celular, o cartão tocado acende o lugar no mapa e "Entrar" leva até ele', async () => {
    vi.stubGlobal('matchMedia', () => ({
      matches: true,
      addEventListener: () => {},
      removeEventListener: () => {},
    }));
    const map = mount(CityMap, { props: { gameOn: true }, global: { stubs } });

    try {
      await map.vm.$nextTick();
      expect(map.get('[data-place-id="hall"]').classes()).toContain('is-highlighted');
      expect(map.findAll('[data-shelf-id]')).toHaveLength(6);

      await map.get('[data-shelf-id="gate"] button').trigger('click');
      expect(map.get('[data-place-id="gate"]').classes()).toContain('is-highlighted');
      expect(map.get('[data-place-id="hall"]').classes()).not.toContain('is-highlighted');
      expect(map.get('[data-shelf-id="gate"] a').attributes('href')).toBe('/city/gate');
      expect(map.find('[data-shelf-id="training"] a').exists()).toBe(false);
      expect(map.get('[data-shelf-id="training"]').text()).toContain('Em obra');
    } finally {
      map.unmount();
      resetPhoneLayout();
      vi.unstubAllGlobals();
    }
  });

  it('abre em tela cheia apenas com o mapa ilustrado (7 marcos) e alterna para a lista acessível', async () => {
    const map = mount(CityMap, { props: { gameOn: true }, global: { stubs } });

    try {
      expect(map.get('h1').text()).toContain('Athenodora');
      expect(map.find('[data-city-directory="true"]').exists()).toBe(false);

      const art = map.get('.city-map-art');
      expect(art.attributes('loading')).toBe('lazy');
      expect(art.attributes('src')).toBe('/imagens/city/athenodora-map.webp');
      expect(art.attributes('srcset')).toContain('/imagens/city/athenodora-map-mobile.webp');

      const mapOpenPins = map.findAll('[data-map-pin="true"][data-place-state="open"]');
      expect(mapOpenPins.every((pin) => pin.element.tagName === 'A')).toBe(true);
      expect(mapOpenPins.map((pin) => pin.attributes('href'))).toEqual([
        '/',
        '/city/gate',
        '/academy',
        '/market',
        '/home',
      ]);

      const gatePin = map.get('[data-place-id="gate"]');
      await gatePin.trigger('mouseenter');
      expect(map.get('.city-map-atlas').classes()).toContain('has-focus');
      expect(gatePin.find('.hotspot-card').text()).toContain('Cruzar o portão');

      await map.get('.city-view-toggle').trigger('click');
      expect(map.find('.city-map-atlas').exists()).toBe(false);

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
        '/city/gate',
        '/academy',
        '/market',
        '/home',
      ]);
      expect(directory.findAll('a').every((link) => link.element.tagName === 'A')).toBe(true);
    } finally {
      map.unmount();
    }
  });

  it('mostra o Portão aberto para fora dos muros e construções sem links, botões mortos ou datas', async () => {
    const map = mount(CityMap, { props: { gameOn: true }, global: { stubs } });

    try {
      const mapConstructions = map.findAll('[data-map-pin="true"][data-place-state="construction"]');
      expect(mapConstructions).toHaveLength(1);
      expect(mapConstructions.every((building) => !building.find('a, button').exists())).toBe(true);
      expect(map.text()).not.toMatch(/\b20\d{2}\b/);

      await map.get('.city-view-toggle').trigger('click');
      const directory = map.get('[data-city-directory="true"]');
      const directoryConstructions = directory.findAll('[data-place-state="construction"]');
      expect(directoryConstructions).toHaveLength(1);
      expect(directoryConstructions.every((building) => !building.find('a, button').exists())).toBe(
        true,
      );
      expect(directory.get('a[href="/academy"]').text()).toContain('Academia dos Sábios');
      const gate = directory
        .findAll('[data-place-state="open"]')
        .find((el) => el.text().includes('Portão'));
      expect(gate?.attributes('href')).toBe('/city/gate');
      expect(gate?.text()).toContain('Fora dos muros');
      expect(directory.text()).toContain('Em construção');
      expect(directory.text()).not.toMatch(/\b20\d{2}\b/);
    } finally {
      map.unmount();
    }
  });

  it('anima só o lugar aberto apontado, sem efeito nos prédios em obra', async () => {
    const map = mount(CityMap, { props: { gameOn: true }, global: { stubs } });

    try {
      expect(map.find('[data-life]').exists()).toBe(false);

      for (const id of ['hall', 'gate', 'academy', 'market', 'home']) {
        const pin = map.get(`[data-place-id="${id}"]`);
        await pin.trigger('mouseenter');
        expect(map.get('[data-life]').attributes('data-life')).toBe(id);
        await pin.trigger('mouseleave');
        expect(map.find('[data-life]').exists()).toBe(false);
      }

      await map.get('[data-place-id="training"]').trigger('mouseenter');
      expect(map.find('[data-life]').exists()).toBe(false);
    } finally {
      map.unmount();
    }
  });

  it('troca a arte pela ilustração noturna quando anoitece', async () => {
    vi.useFakeTimers({ now: new Date(2026, 11, 30, 22, 0), toFake: ['Date'] });
    const map = mount(CityMap, { props: { gameOn: true }, global: { stubs } });

    try {
      await map.vm.$nextTick();
      const art = map.get('.city-map-art');
      expect(art.attributes('src')).toBe('/imagens/city/athenodora-map-night.webp');
      expect(art.attributes('srcset')).toContain('athenodora-map-night-mobile.webp');
    } finally {
      map.unmount();
      vi.useRealTimers();
    }
  });

  it('oculta destinos desativados com a gamificação desligada no modo lista', async () => {
    const map = mount(CityMap, { props: { gameOn: false }, global: { stubs } });

    try {
      await map.get('.city-view-toggle').trigger('click');
      const links = map.get('[data-city-directory="true"]').findAll('a');
      expect(links.map((link) => link.attributes('href'))).not.toContain('/shop');
      expect(links).toHaveLength(11);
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
    currentRoute.path = '/city/gate';
    await onCity.vm.$nextTick();
    expect(onCity.find('a').exists()).toBe(true);
    onCity.unmount();
  });
});
