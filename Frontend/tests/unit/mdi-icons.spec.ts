import { afterEach, describe, expect, it, vi } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { mount } from '@vue/test-utils';
import { createVuetify } from 'vuetify';
import { VBtn, VIcon } from 'vuetify/components';
import { aliases } from 'vuetify/iconsets/mdi-svg';
import { MDI_ICONS, mdiIconSet, mdiPath } from '~/composables/ui/mdiIcons';
import { useConversionHelpers } from '~/features/projects/composables/useConversionHelpers';

/** todos os .vue e .ts de uma pasta, em profundidade */
function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) return sources(full);
    return /\.(vue|ts)$/.test(name) ? [full] : [];
  });
}

describe('tabela de ícones SVG', () => {
  it('tem todos os `mdi-nome` escritos nas telas e nos composables', () => {
    const used = new Set<string>();
    for (const dir of ['components', 'features', 'pages', 'composables']) {
      for (const file of sources(join(process.cwd(), dir))) {
        // o arquivo da própria tabela cita os nomes sem o prefixo; fora dele, o prefixo `mdi-` marca o uso
        if (file.endsWith('mdiIcons.ts')) continue;
        for (const m of readFileSync(file, 'utf8').matchAll(/\bmdi-([a-z0-9]+(?:-[a-z0-9]+)*)/g))
          used.add(m[1]!);
      }
    }
    expect(used.size).toBeGreaterThan(50);
    expect([...used].filter((name) => !MDI_ICONS[name])).toEqual([]);
  });

  it('cobre os ícones montados em tempo de execução pelo tipo de tarefa', () => {
    const { getTaskTypeIcon } = useConversionHelpers();
    const types = ['practice', 'produce', 'test', 'consolidate', 'prepare', 'desconhecido', ''];
    for (const type of types) expect(MDI_ICONS[getTaskTypeIcon(type)], type).toBeTruthy();
  });

  it('cada entrada é um desenho SVG', () => {
    for (const [name, path] of Object.entries(MDI_ICONS)) {
      expect(path, name).toMatch(/^M[\d .,\-A-Za-z]+$/);
    }
  });
});

describe('mdiPath', () => {
  afterEach(() => vi.restoreAllMocks());

  it('troca `mdi-nome` pelo desenho', () => {
    expect(mdiPath('mdi-close')).toBe(MDI_ICONS.close);
  });

  it('deixa passar o que não é `mdi-...` (caminho SVG, svg:, lista)', () => {
    expect(mdiPath('svg:M1,1L2,2Z')).toBe('svg:M1,1L2,2Z');
    expect(mdiPath('M1,1L2,2Z')).toBe('M1,1L2,2Z');
    const list = [['M1,1', 0.5]];
    expect(mdiPath(list)).toBe(list);
  });

  it('um nome desconhecido não desenha nada e avisa uma vez só', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(mdiPath('mdi-nao-existe-123')).toBe('');
    expect(mdiPath('mdi-nao-existe-123')).toBe('');
    expect(warn).toHaveBeenCalledTimes(1);
  });
});

describe('conjunto de ícones no Vuetify', () => {
  const vuetify = createVuetify({
    icons: { defaultSet: 'mdi', aliases, sets: { mdi: mdiIconSet } },
  });
  const mountWith = (component: any, props: Record<string, unknown>) =>
    mount(component, { props, global: { plugins: [vuetify] } });

  it('v-icon com `mdi-nome` desenha o SVG do nome, sem fonte', () => {
    const wrapper = mountWith(VIcon, { icon: 'mdi-close' });
    expect(wrapper.find('svg path').attributes('d')).toBe(MDI_ICONS.close);
    expect(wrapper.find('.mdi').exists()).toBe(false);
  });

  it('botão com ícone à esquerda também desenha o SVG', () => {
    const wrapper = mountWith(VBtn, { prependIcon: 'mdi-plus', text: 'Novo' });
    expect(wrapper.find('svg path').attributes('d')).toBe(MDI_ICONS.plus);
  });

  it('os ícones internos do Vuetify (alias) continuam funcionando', () => {
    const wrapper = mountWith(VIcon, { icon: '$close' });
    expect(wrapper.find('svg path').attributes('d')).toMatch(/^M/);
  });
});
