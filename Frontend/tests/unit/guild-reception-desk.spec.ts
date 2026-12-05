import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { mount, type VueWrapper } from '@vue/test-utils';
import { nextTick } from 'vue';
import GuildReceptionDesk from '~/features/hall/components/GuildReceptionDesk.vue';
import { useUiGuildStore } from '~/stores/uiGuild';
import { useTaskStore } from '~/stores/task';
import { useProjectStore } from '~/stores/project';
import { usePlayerStore } from '~/stores/player';

// a folha vai para o <body> (Teleport): os testes leem de lá
const sheet = () => document.body.querySelector('.sheet');
let wrapper: VueWrapper | null = null;

function mountDesk() {
  wrapper = mount(GuildReceptionDesk, {
    attachTo: document.body,
    global: {
      stubs: { NuxtLink: { template: '<a :href="to" @click.prevent><slot /></a>', props: ['to'] } },
    },
  });
  return wrapper;
}

beforeEach(() => {
  setActivePinia(createPinia());
});

afterEach(() => {
  wrapper?.unmount();
  wrapper = null;
  document.body.innerHTML = '';
});

describe('GuildReceptionDesk (a folha de registro do balcão)', () => {
  it('fica escondida até o balcão abrir', () => {
    mountDesk();
    expect(sheet()).toBeNull();
  });

  it('abre como uma folha só (não um livro) com os números do aventureiro', async () => {
    useTaskStore().tasks = [
      { _id: 'a', status: 'done' },
      { _id: 'b', status: 'completed' },
      { _id: 'c', status: 'doing' },
      { _id: 'd', status: 'todo' },
      { _id: 'e', status: 'pending' },
      { _id: 'f', status: 'todo' },
    ] as any;
    useProjectStore().projects = [{ _id: 'p1' }] as any;
    // o XP é o do herói (servidor), não uma conta das tarefas da tela
    usePlayerStore().totalXp = 345;
    mountDesk();
    useUiGuildStore().openReceptionModal();
    await nextTick();

    expect(sheet()).not.toBeNull();
    expect(document.body.querySelector('.grimoire-book, .page-left, .page-right')).toBeNull();
    expect(sheet()!.getAttribute('role')).toBe('dialog');
    const values = [...document.body.querySelectorAll('.ledger-value')].map((n) => n.textContent);
    // cumpridos, em andamento, na espera, projetos
    expect(values).toEqual(['2', '1', '3', '1']);
    expect(document.body.querySelector('.xp-value')!.textContent).toContain('345');
  });

  it('o selo de cera e o Esc fecham a folha', async () => {
    mountDesk();
    const ui = useUiGuildStore();

    ui.openReceptionModal();
    await nextTick();
    (document.body.querySelector('.close-seal-btn') as HTMLButtonElement).click();
    expect(ui.isReceptionOpen).toBe(false);

    ui.openReceptionModal();
    await nextTick();
    await nextTick();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(ui.isReceptionOpen).toBe(false);
  });

  it('os atalhos levam ao mural e aos arquivos e fecham a folha', async () => {
    mountDesk();
    const ui = useUiGuildStore();
    ui.openReceptionModal();
    await nextTick();

    const links = [...document.body.querySelectorAll<HTMLAnchorElement>('.sheet-actions a')];
    expect(links.map((a) => a.getAttribute('href'))).toEqual(['/tasks', '/projects']);
    links[0]!.click();
    expect(ui.isReceptionOpen).toBe(false);
  });
});
