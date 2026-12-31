import {
  cloneSlotsForWeek,
  defaultMealSlotsTemplate,
  deriveWeekMealSlotsFromRoutine,
  evaluateRecipeForSlot,
  mergeRoutineIntoMealSlots,
  mondayOfWeek,
  normalizeTagList,
} from '../../../src/nutrition/nutrition.rules';
import type { RoutineBlockData } from '../../../src/routine/routine.util';

describe('nutrition.rules (Fase 19 — Fatia 1)', () => {
  it('alinha qualquer data para a segunda-feira da semana', () => {
    // 2026-12-30 é quarta-feira -> segunda foi 2026-12-28
    expect(mondayOfWeek('2026-12-30')).toBe('2026-12-28');
    // 2027-01-03 é domingo -> segunda foi 2026-12-28
    expect(mondayOfWeek('2027-01-03')).toBe('2026-12-28');
    // Segunda continua segunda
    expect(mondayOfWeek('2026-12-28')).toBe('2026-12-28');
  });

  it('normaliza listas de tags sem duplicatas e mantendo a ordem', () => {
    expect(normalizeTagList([' Amendoim ', 'amendoim', '', 'Lactose'])).toEqual(['Amendoim', 'Lactose']);
  });

  it('monta o cardápio semanal sobre a Rotina Invisível inferindo local, tempo e aquecimento', () => {
    const routine: RoutineBlockData[] = [
      {
        id: 'b-work',
        name: 'Escritório',
        kind: 'work',
        daysOfWeek: [1], // segunda
        startMinute: 9 * 60,
        durationMinutes: 8 * 60,
      },
      {
        id: 'b-lunch',
        name: 'Almoço',
        kind: 'meal',
        daysOfWeek: [1],
        startMinute: 12 * 60 + 15,
        durationMinutes: 50,
      },
      {
        id: 'b-commute',
        name: 'Volta para casa',
        kind: 'commute',
        daysOfWeek: [1],
        startMinute: 16 * 60 + 30,
        durationMinutes: 45,
      },
    ];

    const slots = deriveWeekMealSlotsFromRoutine('2026-12-28', defaultMealSlotsTemplate(), routine, []);

    expect(slots).toHaveLength(28); // 7 dias x 4 refeições padrão
    const mondayLunch = slots.find((s) => s.id === '2026-12-28_lunch');
    expect(mondayLunch).toMatchObject({
      plannedMinute: 12 * 60 + 15,
      location: 'work',
      availableMinutes: 50,
      canReheat: true,
    });
    expect(mondayLunch?.routineHint).toContain('Almoço');

    const mondaySnack = slots.find((s) => s.id === '2026-12-28_snack');
    expect(mondaySnack).toMatchObject({
      location: 'transit',
      canReheat: false,
    });
  });

  it('sincroniza contexto de rotina sem apagar receitas nem Plano B escolhidos', () => {
    const base = deriveWeekMealSlotsFromRoutine('2026-12-28', defaultMealSlotsTemplate(), [], []);
    const edited = base.map((slot) =>
      slot.id === '2026-12-28_lunch'
        ? {
            ...slot,
            mealTitle: 'Frango com arroz',
            planBTitle: 'Wrap pronto',
            activeChoice: 'planB' as const,
            status: 'done' as const,
          }
        : slot,
    );

    const freshWithWork = deriveWeekMealSlotsFromRoutine(
      '2026-12-28',
      defaultMealSlotsTemplate(),
      [
        {
          id: 'w1',
          name: 'Trabalho',
          kind: 'work',
          daysOfWeek: [1],
          startMinute: 9 * 60,
          durationMinutes: 8 * 60,
        },
      ],
      [],
    );

    const merged = mergeRoutineIntoMealSlots(edited, freshWithWork);
    const lunch = merged.find((s) => s.id === '2026-12-28_lunch');
    expect(lunch).toMatchObject({
      location: 'work',
      mealTitle: 'Frango com arroz',
      planBTitle: 'Wrap pronto',
      activeChoice: 'planB',
      status: 'done',
    });
  });

  it('clona os slots de uma semana anterior ajustando datas e resetando status/escolha', () => {
    const prev = deriveWeekMealSlotsFromRoutine('2026-12-21', defaultMealSlotsTemplate(), [], []);
    prev[1] = {
      ...prev[1],
      mealTitle: 'Omelete de queijo',
      planBTitle: 'Pão com ovo',
      activeChoice: 'planB',
      status: 'done',
    };

    const cloned = cloneSlotsForWeek(prev, '2026-12-21', '2026-12-28');
    expect(cloned[1]).toMatchObject({
      id: '2026-12-28_lunch',
      date: '2026-12-28',
      mealTitle: 'Omelete de queijo',
      planBTitle: 'Pão com ovo',
      activeChoice: 'primary',
      status: 'planned',
    });
  });

  it('alerta alergias, falta de micro-ondas e portabilidade sem bloquear a pessoa', () => {
    const warnings = evaluateRecipeForSlot(
      {
        title: 'Sopa cremosa com amendoim',
        ingredients: [{ name: 'Amendoim torrado' }, { name: 'Leite integral' }],
        prepMinutes: 45,
        portable: false,
        needsReheat: true,
        tags: [],
      },
      { location: 'street', canReheat: false, availableMinutes: 20 },
      { allergies: ['amendoim'], restrictions: ['leite'], dislikes: [] },
    );

    const codes = warnings.map((w) => w.code);
    expect(codes).toEqual(
      expect.arrayContaining(['allergy', 'restriction', 'needs_reheat', 'not_portable']),
    );
  });
});
