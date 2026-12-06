import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  applyParamPose,
  boneWorlds,
  evalPose,
  resolveParams,
  skinMesh,
  type Puppet,
} from '~/features/hall/composables/puppet';
import { equipmentSignature, prepareHeroPuppet } from '~/features/hero/composables/heroPuppet';
import { HERO_ITEMS } from '~/features/hero/composables/useHeroAvatar';

const load = (): Puppet =>
  JSON.parse(
    readFileSync(resolve(__dirname, '../../public/imagens/hero/puppet/aprendiz/puppet.json'), 'utf-8'),
  );

describe('boneco do herói vestido', () => {
  it('sem itens, só ganha os parâmetros do ator e o resto fica igual', () => {
    const before = load();
    const after = prepareHeroPuppet(load(), { equipped: {} });
    expect(after.draw).toEqual(before.draw);
    expect(after.images).toEqual(before.images);
    expect(after.params!.foco).toEqual({ default: 0 });
    expect(after.params!.cansaco).toEqual(before.params!.cansaco);
  });

  it('cada item equipado vira uma peça presa ao osso do espaço, entre o corpo e os retalhos do rosto', () => {
    const p = prepareHeroPuppet(load(), {
      equipped: { capa: 'manto-azul', familiar: 'gato-preto', arma: 'espada-curta' },
    });
    const ids = p.draw.map((d) => d.id);
    expect(ids.slice(ids.indexOf('figura_pesada') + 1, ids.indexOf('olhos_cansados'))).toEqual([
      'capa-manto-azul',
      'familiar-gato-preto',
      'arma-espada-curta',
    ]);
    const bones = Object.fromEntries(
      p.draw.filter((d) => d.mesh?.bones.length === 1).map((d) => [d.id, d.mesh!.bones[0]]),
    );
    expect(bones).toMatchObject({
      'capa-manto-azul': 'tronco',
      'arma-espada-curta': 'tronco',
      'familiar-gato-preto': 'fixo',
    });
    // a imagem do item cai na pasta dos itens, vista da pasta do boneco
    expect(p.images['capa-manto-azul']![0]).toBe('../../items/manto-azul.webp');
  });

  it('a caixa do item vira px do artboard e a textura cobre o retângulo inteiro', () => {
    const p = prepareHeroPuppet(load(), { equipped: { arma: 'espada-curta' } });
    const sword = HERO_ITEMS.find((i) => i.id === 'espada-curta')!;
    const mesh = p.draw.find((d) => d.id === 'arma-espada-curta')!.mesh!;
    expect(mesh.v[0]).toBeCloseTo(sword.box[0] * p.size[0]);
    expect(mesh.v[1]).toBeCloseTo(sword.box[1] * p.size[1]);
    expect(mesh.v[4]).toBeCloseTo(sword.box[2] * p.size[0]);
    expect(mesh.v[5]).toBeCloseTo(sword.box[3] * p.size[1]);
    expect(mesh.uv).toEqual([0, 0, 1, 0, 1, 1, 0, 1]);
  });

  it('na pose de repouso o item fica onde está; com o tronco girado, acompanha o osso', () => {
    const p = prepareHeroPuppet(load(), { equipped: { capa: 'manto-azul' } });
    const mesh = p.draw.find((d) => d.id === 'capa-manto-azul')!.mesh!;
    const rest = boneWorlds(p, evalPose(p, null, 0));
    const out = new Float32Array(mesh.v.length);
    skinMesh(mesh, rest, out);
    mesh.v.forEach((x, i) => expect(out[i]).toBeCloseTo(x, 3));

    const pose = evalPose(p, null, 0);
    pose.bones.tronco!.rotation += 0.1;
    skinMesh(mesh, boneWorlds(p, pose), out);
    expect(Math.abs(out[0]! - mesh.v[0]!) + Math.abs(out[1]! - mesh.v[1]!)).toBeGreaterThan(1);
  });

  it('o gato, preso ao osso fixo, não se mexe com o tronco', () => {
    const p = prepareHeroPuppet(load(), { equipped: { familiar: 'gato-preto' } });
    const mesh = p.draw.find((d) => d.id === 'familiar-gato-preto')!.mesh!;
    const pose = evalPose(p, null, 0);
    pose.bones.tronco!.rotation += 0.3;
    const out = new Float32Array(mesh.v.length);
    skinMesh(mesh, boneWorlds(p, pose), out);
    mesh.v.forEach((x, i) => expect(out[i]).toBeCloseTo(x, 3));
  });

  it('o foco abaixa a cabeça pelo mesmo caminho do cansaço', () => {
    const p = prepareHeroPuppet(load(), {});
    const pose = evalPose(p, null, 0);
    const head = pose.bones.cabeca!.rotation;
    applyParamPose(p, pose, resolveParams(p, { foco: 1 }));
    expect(pose.bones.cabeca!.rotation).toBeGreaterThan(head);
    const tired = evalPose(p, null, 0);
    applyParamPose(p, tired, resolveParams(p, { foco: 0 }));
    expect(tired.bones.cabeca!.rotation).toBe(head);
  });

  it('item desconhecido é ignorado e a assinatura do equipamento muda com ele', () => {
    const before = load();
    const p = prepareHeroPuppet(before, { equipped: { capa: 'capa-que-nao-existe' } });
    expect(p.draw.some((d) => d.id.startsWith('capa-'))).toBe(false);
    expect(equipmentSignature({ capa: 'a', arma: null })).toBe('capa:a');
    expect(equipmentSignature({})).toBe('');
    expect(equipmentSignature({ capa: 'a', arma: 'b' })).not.toBe(equipmentSignature({ capa: 'a' }));
  });
});
