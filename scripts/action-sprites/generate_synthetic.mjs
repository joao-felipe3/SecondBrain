#!/usr/bin/env node
/**
 * Gera sprites sintéticos de prova (silhueta SVG em tira horizontal + manifest.json)
 * para validar o ActionSpritePlayer antes dos renders finais do Blender.
 */
import fs from 'node:fs';
import path from 'node:path';

const OUT_DIR = path.resolve('Frontend/public/sprites/synthetic/hero');
fs.mkdirSync(OUT_DIR, { recursive: true });

function makeStripSvg(color, frames = 4, size = 96) {
  const width = frames * size;
  const circles = Array.from({ length: frames }, (_, i) => {
    const cx = i * size + size / 2;
    const cy = size / 2 + (i % 2 === 0 ? -4 : 4);
    const r = 24 + (i === 2 ? 4 : 0);
    return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${color}" stroke="#f5ebd6" stroke-width="3" />`;
  }).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${size}" viewBox="0 0 ${width} ${size}">${circles}</svg>`;
}

const specs = {
  idle: { color: '#60a5fa', frames: 4, fps: 4, loop: true },
  attack: { color: '#f59e0b', frames: 4, fps: 10, loop: false },
  hit: { color: '#ef4444', frames: 4, fps: 10, loop: false },
  victory: { color: '#22c55e', frames: 4, fps: 6, loop: true },
};

const actions = {};
for (const [name, cfg] of Object.entries(specs)) {
  const fileName = `${name}.svg`;
  fs.writeFileSync(path.join(OUT_DIR, fileName), makeStripSvg(cfg.color, cfg.frames), 'utf8');
  actions[name] = {
    sheet: `/sprites/synthetic/hero/${fileName}`,
    frames: cfg.frames,
    fps: cfg.fps,
    loop: cfg.loop,
  };
}

const manifest = {
  version: 1,
  actorId: 'hero-synthetic',
  frameSize: 96,
  layers: ['base'],
  actions,
};

fs.writeFileSync(path.join(OUT_DIR, 'manifest.json'), JSON.stringify(manifest, null, 2), 'utf8');
console.log(`Generated synthetic sprites in ${OUT_DIR}`);
