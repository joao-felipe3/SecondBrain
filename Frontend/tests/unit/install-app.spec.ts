import { mount } from '@vue/test-utils';
import { nextTick } from 'vue';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { checkConnection, testDatabase, watchConnection } from '~/composables/offline/connection';
import { keepForLater, openOutbox } from '~/composables/offline/outbox';
import { watchInstallOffer } from '~/composables/ui/useInstallApp';
import ConnectionPill from '~/components/shared/ConnectionPill.vue';
import TestEnvironmentTab from '~/components/shared/TestEnvironmentTab.vue';
import InstallAppSettings from '~/features/settings/components/InstallAppSettings.vue';
import { createPinia, setActivePinia } from 'pinia';

afterEach(() => vi.restoreAllMocks());

describe('instalar o app', () => {
  it('só oferece quando o navegador deixa, sem abrir nada sozinho, e some depois de instalado', async () => {
    watchInstallOffer();
    const wrapper = mount(InstallAppSettings);
    expect(wrapper.text()).toBe('');

    const prompt = vi.fn().mockResolvedValue(undefined);
    const offer = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
      prompt,
      userChoice: Promise.resolve({ outcome: 'accepted' }),
    });
    window.dispatchEvent(offer);
    await nextTick();
    expect(offer.defaultPrevented).toBe(true);
    expect(prompt).not.toHaveBeenCalled();
    await wrapper.get('button').trigger('click');
    expect(prompt).toHaveBeenCalledTimes(1);
    await nextTick();
    expect(wrapper.text()).toBe('');
  });

  it('no iPhone, que não tem o aviso, explica o caminho pelo menu', async () => {
    vi.spyOn(window.navigator, 'userAgent', 'get').mockReturnValue(
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18)',
    );
    watchInstallOffer();
    const wrapper = mount(InstallAppSettings);
    expect(wrapper.text()).toContain('Adicionar à Tela de Início');
    expect(wrapper.find('button').exists()).toBe(false);
  });
});

describe('faixa de conexão', () => {
  it('fica escondida com tudo certo e conta o que está guardado', async () => {
    setActivePinia(createPinia());
    window.localStorage.clear();
    openOutbox();
    const wrapper = mount(ConnectionPill);
    expect(wrapper.find('[role="status"]').exists()).toBe(false);

    watchConnection(async () => false);
    await checkConnection();
    await nextTick();
    expect(wrapper.text()).toBe('Sem conexão');
    expect(document.documentElement.classList.contains('has-connection-pill')).toBe(true);
    keepForLater({ kind: 'mood', method: 'POST', path: '/x', body: {} });
    await nextTick();
    expect(wrapper.text()).toBe('Sem conexão · 1 registro guardado');
    watchConnection(null);
    await nextTick();
    expect(wrapper.text()).toBe('Enviando 1 registro guardado');
    wrapper.unmount();
    expect(document.documentElement.classList.contains('has-connection-pill')).toBe(false);
    window.localStorage.clear();
    openOutbox();
  });
});

describe('ambiente de teste', () => {
  it('só é avisado quando o servidor está com o banco de teste', async () => {
    const wrapper = mount(TestEnvironmentTab);
    expect(wrapper.text()).toBe('');
    testDatabase.value = true;
    await nextTick();
    expect(wrapper.text()).toBe('Ambiente de teste');
    testDatabase.value = false;
  });
});
