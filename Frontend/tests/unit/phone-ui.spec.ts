// Peças comuns das telas de celular: a regra de quando valem, a barra de baixo, a folha de tela cheia e o botão voltar.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mount, type VueWrapper } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { defineComponent, h, nextTick, reactive } from 'vue';
import PhoneBar from '~/components/phone/PhoneBar.vue';
import PhoneRoom from '~/components/phone/PhoneRoom.vue';
import PhoneSheet from '~/components/phone/PhoneSheet.vue';
import { useFocusPanel } from '~/composables/ui/useFocusPanel';
import { PHONE_QUERY, resetPhoneLayout, usePhoneLayout } from '~/composables/ui/usePhoneLayout';
import { closeSearch, useSearchPalette } from '~/composables/ui/useSearchPalette';
import { useMonitoring } from '~/composables/useMonitoring';
import { resetPomodoroState, usePomodoro } from '~/composables/usePomodoro';
import { resetSettingsState, useSettings } from '~/composables/useSettings';
import { useAlertsStore } from '~/stores/alerts';
import { usePlayerStore } from '~/stores/player';

const route = reactive({ path: '/tasks' });
const guards: Array<() => boolean | undefined> = [];
vi.mock('vue-router', () => ({
  useRoute: () => route,
  useRouter: () => ({
    push: vi.fn(),
    beforeEach: (fn: () => boolean | undefined) => {
      guards.push(fn);
      return () => guards.splice(guards.indexOf(fn), 1);
    },
  }),
}));

const stubs = { NuxtLink: { template: '<a :href="to" @click.prevent><slot /></a>', props: ['to'] } };
let wrapper: VueWrapper | null = null;

beforeEach(() => {
  setActivePinia(createPinia());
  resetPhoneLayout();
  route.path = '/tasks';
});
afterEach(() => {
  wrapper?.unmount();
  wrapper = null;
  vi.unstubAllGlobals();
  document.body.innerHTML = '';
});

describe('usePhoneLayout', () => {
  const Probe = defineComponent({
    setup() {
      const { isPhone } = usePhoneLayout();
      return () => h('p', String(isPhone.value));
    },
  });

  it('só decide depois de montar, marca o <html> e acompanha a tela', async () => {
    let onChange = () => undefined as void;
    const query = {
      matches: true,
      addEventListener: (_: string, fn: () => void) => (onChange = fn),
      removeEventListener: vi.fn(),
    };
    const matchMedia = vi.fn(() => query);
    vi.stubGlobal('matchMedia', matchMedia);

    wrapper = mount(Probe);
    expect(wrapper.text()).toBe('null');
    await nextTick();
    expect(matchMedia).toHaveBeenCalledWith(PHONE_QUERY);
    expect(wrapper.text()).toBe('true');
    expect(document.documentElement.classList.contains('is-phone')).toBe(true);

    query.matches = false;
    onChange();
    await nextTick();
    expect(wrapper.text()).toBe('false');
    expect(document.documentElement.classList.contains('is-phone')).toBe(false);
  });
});

describe('PhoneBar', () => {
  const mountBar = () => {
    wrapper = mount(PhoneBar, { attachTo: document.body, global: { stubs } });
    return wrapper;
  };
  const item = (text: string) => wrapper!.findAll('.bar-item').find((i) => i.text().includes(text))!;
  afterEach(() => {
    closeSearch();
    resetPomodoroState();
    useFocusPanel().isOpen.value = false;
  });

  it('tem Saguão, Mural, Criar, Agenda e Mais, e marca a sala atual', () => {
    const bar = mountBar();
    expect(bar.findAll('.bar-item').map((i) => i.findAll('span')[1]!.text())).toEqual([
      'Saguão',
      'Mural',
      'Criar',
      'Agenda',
      'Mais',
    ]);
    expect(bar.find('[aria-current="page"]').attributes('href')).toBe('/tasks');
  });

  it('o botão central abre a criação rápida ocioso e vira cronômetro com foco ativo', async () => {
    const bar = mountBar();
    await item('Criar').trigger('click');
    const createSheet = bar.find('#phone-create');
    expect(createSheet.exists()).toBe(true);
    expect(createSheet.findAll('.create-row-body strong').map((el) => el.text())).toEqual([
      'Nova Missão',
      'Anotação rápida',
      'Relógio de Foco',
    ]);
    await createSheet.findAll('.create-row')[2]!.trigger('click');
    expect(useFocusPanel().isOpen.value).toBe(true);
    expect(bar.find('#phone-create').exists()).toBe(false);

    useFocusPanel().isOpen.value = false;
    usePomodoro().startFocus('t1');
    await nextTick();
    const timerBtn = bar.find('.bar-focus');
    expect(timerBtn.classes()).toContain('is-running');
    expect(timerBtn.text()).toContain(usePomodoro().display.value);
    await timerBtn.trigger('click');
    expect(useFocusPanel().isOpen.value).toBe(true);
    await timerBtn.trigger('click');
    expect(useFocusPanel().isOpen.value).toBe(false);
  });

  it('o Mais traz o resto; escolher faz a ação e fecha', async () => {
    const bar = mountBar();
    await item('Mais').trigger('click');
    expect(bar.findAll('.more-group-title').map((g) => g.text())).toEqual([
      'Ações rápidas',
      'Salas da Guilda',
      'Cidade',
      'Personagem & Guilda',
    ]);
    expect(bar.findAll('.more-tile').map((t) => t.find('.more-label').text())).toEqual([
      'Buscar',
      'Anotação rápida',
      'Nova nota',
      'Notas',
      'Meu dia',
      'Projetos',
      'Crônicas',
      'Evolução',
      'Taverna',
      'Mapa',
      'Portão',
      'Academia',
      'Treino',
      'Mercado',
      'Casa',
      'Herói',
      'Revisão',
      'Ajustes',
    ]);
    for (const place of ['/city', '/city/gate', '/academy', '/training', '/market', '/home']) {
      expect(bar.find(`.more-tile[href="${place}"]`).exists(), place).toBe(true);
    }
    await bar.findAll('.more-tile')[0]!.trigger('click');
    expect(useSearchPalette().isOpen.value).toBe(true);
    expect(item('Mais').attributes('aria-expanded')).toBe('false');
  });

  it('mostra o atalho Vigília no Mais quando o monitoramento está ligado e abre a gaveta', async () => {
    const { settings } = useSettings();
    settings.value = { monitoringEnabled: true };
    const monitoring = useMonitoring();
    monitoring.closeDrawer();
    try {
      const bar = mountBar();
      await item('Mais').trigger('click');
      const vigil = bar.findAll('.more-tile').find((t) => t.find('.more-label').text() === 'Vigília')!;
      expect(vigil).toBeTruthy();
      await vigil.trigger('click');
      expect(monitoring.drawerOpen.value).toBe(true);
    } finally {
      monitoring.closeDrawer();
      resetSettingsState();
    }
  });

  it('mostra os alertas não lidos no Mais e no Herói, que abre a ficha', async () => {
    const bar = mountBar();
    useAlertsStore().alerts = [{ _id: 'a', type: 'warning', message: 'x', isRead: false }];
    await nextTick();
    expect(item('Mais').find('.nav-badge').text()).toBe('1');
    await item('Mais').trigger('click');
    const hero = bar.findAll('.more-tile').find((t) => t.text().includes('Herói'))!;
    expect(hero.find('.nav-badge').text()).toBe('1');
    await hero.trigger('click');
    expect(usePlayerStore().isSheetOpen).toBe(true);
  });

  it('some fora das salas', async () => {
    const bar = mountBar();
    route.path = '/qualquer';
    await nextTick();
    expect(bar.find('.phone-bar').exists()).toBe(false);
  });
});

describe('PhoneRoom', () => {
  it('mostra o recorte da sala, o título e o botão preso só quando há', () => {
    wrapper = mount(PhoneRoom, {
      props: { title: 'Mural', art: 'mural' },
      slots: { default: 'conteúdo', status: '12 missões' },
    });
    expect(wrapper.find('.phone-head').attributes('style')).toContain('/imagens/phone/mural.webp');
    expect(wrapper.find('h1').text()).toBe('Mural');
    expect(wrapper.find('.phone-status').text()).toBe('12 missões');
    expect(wrapper.find('.phone-dock').exists()).toBe(false);
  });
});

describe('PhoneSheet', () => {
  const mountSheet = () => {
    wrapper = mount(PhoneSheet, {
      attachTo: document.body,
      props: { title: 'Contrato' },
      global: { stubs: { teleport: true } },
    });
    return wrapper;
  };

  it('fecha pelo voltar da tela, pelo Esc e pelo voltar do aparelho', async () => {
    const sheet = mountSheet();
    await sheet.find('[aria-label="Voltar"]').trigger('click');
    expect(sheet.emitted('close')).toHaveLength(1);

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(sheet.emitted('close')).toHaveLength(2);

    window.dispatchEvent(new PopStateEvent('popstate'));
    expect(guards.at(-1)!()).toBe(false); // fica na mesma sala
    expect(sheet.emitted('close')).toHaveLength(3);
  });

  it('trocar de sala por um link não é o voltar: a folha não segura', () => {
    const sheet = mountSheet();
    expect(guards.at(-1)!()).not.toBe(false);
    expect(sheet.emitted('close')).toBeUndefined();
  });
});
