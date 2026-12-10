#!/usr/bin/env node
/**
 * Empacotador de sprites para folha WebP + manifest.json (Fase 10, Fatia 7, item 47).
 * Valida orçamento de tamanho por folha (<= 250 KB) e gera `manifest.json`.
 */
import fs from 'node:fs';
import path from 'node:path';

export const MAX_SHEET_BYTES = 250 * 1024;

export function buildManifest({
  actorId,
  frameSize = 128,
  actions = {},
  layers = ['base'],
}) {
  return {
    version: 1,
    actorId,
    frameSize,
    layers,
    actions,
  };
}

export function checkSheetBudget(filePath, maxBytes = MAX_SHEET_BYTES) {
  const stat = fs.statSync(filePath);
  if (stat.size > maxBytes) {
    throw new Error(
      `Folha ${path.basename(filePath)} excede o orçamento (${stat.size} > ${maxBytes} bytes).`,
    );
  }
  return stat.size;
}
