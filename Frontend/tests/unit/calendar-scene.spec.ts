import { describe, it, expect } from 'vitest';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  CALENDAR_BG_URL,
  CALENDAR_FLAMES,
  CALENDAR_IMAGE,
  CALENDAR_PARCHMENT_URL,
  CALENDAR_RECTS,
  CALENDAR_SAFE_BAND,
  PARCHMENT_SLICE,
  calendarFlameStyle,
  isCompactCalendar,
  rectStyle,
  type SceneRect,
} from '~/features/calendar/composables/useCalendarScene';
import { libraryFlameStyle, LIBRARY_FLAMES } from '~/composables/scene/useLibraryScene';

const inside = (inner: SceneRect, outer: SceneRect) =>
  inner.x >= outer.x &&
  inner.y >= outer.y &&
  inner.x + inner.w <= outer.x + outer.w &&
  inner.y + inner.h <= outer.y + outer.h;

describe('geometria da Sala de Campanhas', () => {
  const rects = Object.entries(CALENDAR_RECTS) as Array<[string, SceneRect]>;

  it('todo retângulo cabe na arte', () => {
    for (const [name, rect] of rects) {
      expect(rect.x, name).toBeGreaterThanOrEqual(0);
      expect(rect.y, name).toBeGreaterThanOrEqual(0);
      expect(rect.x + rect.w, name).toBeLessThanOrEqual(1);
      expect(rect.y + rect.h, name).toBeLessThanOrEqual(1);
    }
  });

  it('os dias ficam dentro do pergaminho, e o pergaminho entre as colunas do quadro', () => {
    expect(inside(CALENDAR_RECTS.grid, CALENDAR_RECTS.parchment)).toBe(true);
    // colunas entalhadas do quadro: 28% a 68,3% da largura; arco em cima (28%) e prateleira embaixo (75,5%)
    expect(CALENDAR_RECTS.parchment.x).toBeGreaterThanOrEqual(0.28);
    expect(CALENDAR_RECTS.parchment.x + CALENDAR_RECTS.parchment.w).toBeLessThanOrEqual(0.683);
    expect(CALENDAR_RECTS.parchment.y).toBeGreaterThanOrEqual(0.28);
    expect(CALENDAR_RECTS.parchment.y + CALENDAR_RECTS.parchment.h).toBeLessThanOrEqual(0.755);
  });

  it('a agenda cabe no rolo, a placa fica sobre o quadro e a barra nas tábuas de baixo', () => {
    expect(CALENDAR_RECTS.agenda.x).toBeGreaterThan(
      CALENDAR_RECTS.parchment.x + CALENDAR_RECTS.parchment.w,
    );
    expect(CALENDAR_RECTS.sign.y + CALENDAR_RECTS.sign.h).toBeLessThan(CALENDAR_RECTS.parchment.y);
    expect(CALENDAR_RECTS.bar.y).toBeGreaterThan(
      CALENDAR_RECTS.parchment.y + CALENDAR_RECTS.parchment.h,
    );
    expect(
      inside({ ...CALENDAR_RECTS.bar, h: CALENDAR_RECTS.bar.h }, { x: 0.28, y: 0, w: 0.405, h: 1 }),
    ).toBe(true);
  });

  it('a faixa que nunca sai da tela contém a placa, o quadro, a agenda e as placas de latão', () => {
    for (const [name, rect] of rects) {
      expect(rect.y, name).toBeGreaterThan(CALENDAR_SAFE_BAND.top);
      expect(rect.y + rect.h, name).toBeLessThan(CALENDAR_SAFE_BAND.bottom);
    }
    // o CSS do fundo desfocado usa esta proporção (3840 / 2143 / 0,8)
    const band = CALENDAR_SAFE_BAND.bottom - CALENDAR_SAFE_BAND.top;
    expect(CALENDAR_IMAGE.w / CALENDAR_IMAGE.h / band).toBeCloseTo(2.24, 2);
  });

  it('a grade dá a cada dia espaço de sobra para o número e as marcas', () => {
    // 1920×1080: 7 colunas e 6 linhas (mais a linha dos dias da semana)
    const width = (CALENDAR_RECTS.grid.w * 1920) / 7;
    const height = ((CALENDAR_RECTS.grid.h * (1920 * CALENDAR_IMAGE.h)) / CALENDAR_IMAGE.w - 28) / 6;
    expect(width).toBeGreaterThan(90);
    expect(height).toBeGreaterThan(60);
  });

  it('transforma retângulos em porcentagens do palco', () => {
    expect(rectStyle({ x: 0.25, y: 0.5, w: 0.1, h: 0.2 })).toEqual({
      left: '25%',
      top: '50%',
      width: '10%',
      height: '20%',
    });
  });

  it('as chamas ficam dentro da arte e usam a mesma conta das outras salas', () => {
    for (const flame of CALENDAR_FLAMES) {
      expect(flame.x).toBeGreaterThan(0);
      expect(flame.x).toBeLessThan(CALENDAR_IMAGE.w);
      expect(flame.top).toBeLessThan(flame.base);
      expect(flame.base).toBeLessThan(CALENDAR_IMAGE.h);
    }
    const torch = CALENDAR_FLAMES[0]!;
    const style = calendarFlameStyle(torch);
    const left = parseFloat(style.left!) / 100;
    const width = parseFloat(style.width!) / 100;
    // o centro do sprite cai sobre o eixo da chama pintada
    expect((left + width / 2) * CALENDAR_IMAGE.w).toBeCloseTo(torch.x, 0);
    // e a conta da biblioteca continua a mesma depois de virar função de qualquer arte
    expect(libraryFlameStyle(LIBRARY_FLAMES[0]!).width).toMatch(/%$/);
  });

  it('as telas estreitas e em pé usam o cartão de pergaminho', () => {
    expect(isCompactCalendar(390, 844)).toBe(true);
    expect(isCompactCalendar(800, 600)).toBe(true);
    expect(isCompactCalendar(1100, 1400)).toBe(true);
    expect(isCompactCalendar(1366, 768)).toBe(false);
    expect(isCompactCalendar(1920, 940)).toBe(false);
  });

  it('tem no disco a arte do fundo e o pergaminho recortado', () => {
    expect(existsSync(resolve(process.cwd(), `public${CALENDAR_BG_URL}`))).toBe(true);
    expect(existsSync(resolve(process.cwd(), `public${CALENDAR_PARCHMENT_URL}`))).toBe(true);
    expect(PARCHMENT_SLICE).toBeGreaterThan(0);
  });
});
