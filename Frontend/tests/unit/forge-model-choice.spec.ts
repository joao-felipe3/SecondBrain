import { describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import { defineComponent, h } from 'vue';
import ConversionActions from '~/features/projects/components/dialogs/conversion/ConversionActions.vue';
import ModelSelectionDialog from '~/features/projects/components/dialogs/conversion/ModelSelectionDialog.vue';
import { FORGE_MODELS, forgeModelLabel } from '~/features/projects/composables/forgeModels';

const slot = (tag: string) =>
  defineComponent({
    setup:
      (_p, { slots }) =>
      () =>
        h(tag, slots.default?.()),
  });
const stubs = {
  VBtn: slot('button'),
  VDialog: slot('div'),
  VCard: slot('div'),
  VCardTitle: slot('div'),
  VCardText: slot('div'),
  VCardActions: slot('div'),
  VDivider: slot('hr'),
  VRadio: defineComponent({ props: ['value', 'label'], setup: (p) => () => h('i', String(p.label)) }),
  VRadioGroup: defineComponent({
    name: 'VRadioGroup',
    props: ['modelValue'],
    emits: ['update:modelValue'],
    setup:
      (_p, { slots }) =>
      () =>
        h('div', slots.default?.()),
  }),
};

describe('ConversionActions: antes de haver missões', () => {
  const open = (props = {}) =>
    mount(ConversionActions as any, {
      props: {
        currentGeneratedResult: null,
        isLastLeaf: false,
        processing: false,
        differencePercentage: 0,
        approvedTasksCount: 0,
        canForge: true,
        ...props,
      },
      global: { components: stubs },
    });
  const labels = (w: any) => w.findAll('button').map((b: any) => b.text());

  it('oferece escolher o modelo', async () => {
    const w = open();
    expect(labels(w)).toEqual(['Cancelar tudo', 'Escolher modelo e forjar']);
    await w.findAll('button')[1]!.trigger('click');
    expect(w.emitted('open-model-selection')).toHaveLength(1);
  });

  it('depois de falhar, oferece tentar de novo ou trocar o modelo', async () => {
    const w = open({ failed: true });
    expect(labels(w)).toEqual(['Cancelar tudo', 'Tentar de novo', 'Trocar modelo']);
    await w.findAll('button')[1]!.trigger('click');
    expect(w.emitted('retry')).toHaveLength(1);
  });

  it('gerando ou sem pacote, só cancelar', () => {
    expect(labels(open({ processing: true }))).toEqual(['Cancelar tudo']);
    expect(labels(open({ canForge: false }))).toEqual(['Cancelar tudo']);
  });
});

describe('ModelSelectionDialog', () => {
  const open = (props = {}) =>
    mount(ModelSelectionDialog as any, {
      props: { modelValue: false, ...props },
      global: { components: stubs },
    });

  it('começa no modelo padrão, que é grátis, e envia o escolhido', async () => {
    const w = open();
    await w.setProps({ modelValue: true });
    expect(w.findAll('i').map((i) => i.text())).toEqual(FORGE_MODELS.map((m) => m.label));
    const confirm = () => w.findAll('button').find((b) => b.text() === 'Forjar missões')!;
    await confirm().trigger('click');
    w.findComponent({ name: 'VRadioGroup' }).vm.$emit('update:modelValue', 'gemini-3.8-flash');
    await confirm().trigger('click');
    expect(w.emitted('choose')).toEqual([[''], ['gemini-3.8-flash']]);
  });

  it('ao reabrir, volta ao modelo em uso; com missões em revisão, avisa que serão refeitas', async () => {
    const w = open({ current: 'gemini-3.5-flash', replaces: true });
    await w.setProps({ modelValue: true });
    const group = w.findComponent({ name: 'VRadioGroup' });
    group.vm.$emit('update:modelValue', '');
    await w.setProps({ modelValue: false });
    await w.setProps({ modelValue: true });
    expect(group.props('modelValue')).toBe('gemini-3.5-flash');
    expect(w.text()).toContain('serão geradas de novo');
  });

  it('um modelo fora da lista aparece pelo próprio nome', () => {
    expect(forgeModelLabel('')).toBe('Modelo padrão (grátis)');
    expect(forgeModelLabel('outro')).toBe('outro');
  });
});
