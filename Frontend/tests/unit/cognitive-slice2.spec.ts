import { describe, it, expect, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import ExecutionModeOverlay from '~/features/pomodoro/components/ExecutionModeOverlay.vue';
import DeepWorkScoreBadge from '~/features/pomodoro/components/DeepWorkScoreBadge.vue';
import PanoramicBreakCard from '~/features/pomodoro/components/PanoramicBreakCard.vue';
import type { Task } from '~/models/Task';

const makeTask = (overrides: Partial<Task> = {}): Task => ({
  _id: 't1',
  name: 'Implementar módulo',
  status: 'doing',
  kind: 'quest',
  difficult: 4,
  pomodorosPlanned: 4,
  deadline: new Date().toISOString(),
  experience: 0,
  isConcluded: false,
  late: false,
  prize: 0,
  recurrency: 'no-recurrence',
  notification: new Date(),
  ...overrides,
});

describe('Fase 12 Fatia 2: Modo Execução Guiado, Deep Work 4h e Pausa Limpa', () => {
  it('ExecutionModeOverlay unifica em 1 campo com chips, foco visual recolhido e bloqueia Maker sem critério', async () => {
    const validateStart = vi.fn().mockResolvedValue({ allowed: true });
    const w = mount(ExecutionModeOverlay, {
      props: {
        open: true,
        phase: 'setup',
        tasks: [
          makeTask({
            checklist: [{ item: 'Ouvir 20 pares z/zh', completed: false, order: 0 }],
          }),
        ],
        focusMinutes: 25,
        deepMissionMinDifficulty: 3,
        deepMissionMinPomodoros: 3,
        intrusions: [],
        validateStart,
      },
    });

    expect(w.text()).toContain('Passo 1 de 2');
    await w.find('.exec-btn--primary').trigger('click');
    expect(w.text()).toContain('Passo 2 de 2');

    // Apenas 1 campo de texto (sem duplicação de pergunta) e foco visual recolhido por padrão
    expect(w.findAll('input[type="text"]')).toHaveLength(1);
    expect(w.find('.vfe-box').exists()).toBe(false);

    // Seleciona Bloco Maker sem successCriteria -> deve bloquear
    const makerBtn = w.findAll('.exec-pill').find((b) => b.text().includes('Bloco Maker'))!;
    await makerBtn.trigger('click');

    await w.find('.exec-btn--primary').trigger('click');
    expect(w.find('.exec-error').text()).toContain('critério observável');

    // Expande overlay em tela cheia de foco visual + respiração e pula
    await w.find('.exec-vfe-toggle').trigger('click');
    const overlay = w.find('.vfe-overlay.vfe-box');
    expect(overlay.exists()).toBe(true);
    expect(overlay.text()).toContain('Inspire pelo nariz');
    expect(overlay.text()).toContain('Inspire 4s');
    expect(overlay.text()).toContain('Segure 2s');
    expect(overlay.text()).toContain('Expire 6s');
    await w.find('.vfe-btn').trigger('click');
    expect(w.find('.vfe-box').exists()).toBe(false);

    // Testa Tab no input vazio aceitando a primeira sugestão, depois clique no chip marcando .is-selected
    await w.find('input[type="text"]').trigger('keydown.tab');
    expect(w.find('.exec-chip.is-selected').exists()).toBe(true);

    // Clica em sugestão de 1 clique e inicia -> emite start e close para abrir o Modo Foco real
    await w.find('.exec-chip').trigger('click');
    expect(w.find('.exec-chip').classes()).toContain('is-selected');
    await w.find('.exec-btn--primary').trigger('click');

    expect(validateStart).toHaveBeenCalledWith('maker', 't1', 'Fazer: Ouvir 20 pares z/zh');
    expect(w.emitted('start')?.[0]).toEqual([
      {
        taskId: 't1',
        mode: 'maker',
        intention: 'Fazer: Ouvir 20 pares z/zh',
        successCriteria: 'Fazer: Ouvir 20 pares z/zh',
      },
    ]);
    expect(w.emitted('close')).toBeTruthy();
  });

  it('ExecutionModeOverlay no modo debrief exibe intrusões e emite debrief + close', async () => {
    const w = mount(ExecutionModeOverlay, {
      props: {
        open: true,
        phase: 'debrief',
        tasks: [makeTask()],
        intrusions: ['Responder e-mail'],
      },
    });

    expect(w.text()).toContain('Debrief da Sessão');
    expect(w.text()).toContain('Intrusões capturadas: 1');

    const inputs = w.findAll('input[type="text"]');
    await inputs[0]!.setValue('API concluída');
    await inputs[1]!.setValue('Sem bloqueios');
    await w.find('.exec-btn--primary').trigger('click');

    expect(w.emitted('debrief')?.[0]).toEqual([
      { progress: 'API concluída', blocker: 'Sem bloqueios' },
    ]);
    expect(w.emitted('close')).toBeTruthy();
  });

  it('DeepWorkScoreBadge exibe progresso vs 4h e aviso gentil ao atingir 240 min', () => {
    const w = mount(DeepWorkScoreBadge, {
      props: { minutesToday: 245, targetMinutes: 240, reachedFourHours: true, enabled: true },
    });
    expect(w.text()).toContain('4h 5min / 4h');
    expect(w.find('.dw-gentle').exists()).toBe(true);

    const hidden = mount(DeepWorkScoreBadge, {
      props: { minutesToday: 60, enabled: false },
    });
    expect(hidden.find('.dw-badge').exists()).toBe(false);
  });

  it('PanoramicBreakCard exibe visão panorâmica em overlay, lista de domínios da Pausa Limpa e fecha', async () => {
    const w = mount(PanoramicBreakCard, {
      props: {
        blockedDomains: ['instagram.com', 'tiktok.com'],
        detectedDomain: 'instagram.com',
      },
    });
    expect(w.text()).toContain('Expansão do Campo Visual');
    expect(w.text()).toContain('instagram.com');
    expect(w.find('.pan-warn').text()).toContain('instagram.com');

    await w.find('.pan-btn').trigger('click');
    const overlay = w.find('.pvo-overlay');
    expect(overlay.exists()).toBe(true);
    expect(overlay.text()).toContain('Inspire 4s');
    expect(overlay.text()).toContain('Expire 6s');

    await w.find('.pvo-btn').trigger('click');
    expect(w.find('.pvo-overlay').exists()).toBe(false);
  });
});
