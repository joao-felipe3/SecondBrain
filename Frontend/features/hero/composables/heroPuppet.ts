// Monta o boneco do herói no navegador: veste os itens equipados e acrescenta os parâmetros do ator. Roda sobre o
// `puppet.json` já carregado (gerado por `scripts/hero-avatar/rig_hero.py`), então não precisa refazer a arte nem o
// pipeline do Gemini. Os itens são recortes com alfa na mesma tela de 1024×1536 do boneco: cada um vira um
// quadrilátero preso a um osso e acompanha a respiração e a postura.
import {
  boneWorlds,
  evalPose,
  type Puppet,
  type PuppetDrawable,
  type PuppetMesh,
} from '~/features/hall/composables/puppet';
import type { HeroWound } from '~/composables/utils/character';
import {
  WORN_FACE_KEY,
  layersFor,
  woundLayers,
  type HeroEquipped,
  type HeroLayer,
  type HeroSlot,
} from '~/features/hero/composables/useHeroAvatar';

/** O osso que carrega cada espaço: manto e espada acompanham o tronco; o familiar fica no chão. */
export const SLOT_BONE: Record<HeroSlot, string> = { capa: 'tronco', arma: 'tronco', familiar: 'fixo' };

/** Camadas do boneco depois das quais os itens entram (a pintura do corpo); os retalhos do rosto vêm por cima. */
const BODY_LAYERS = ['figura', 'figura_pesada'];

/** Deslocamento de pose do `foco`: cabeça um pouco baixa, de quem está concentrado. */
const FOCO_POSE = { cabeca: { rotation: 0.06 } };

/** Pasta dos itens vista da pasta do `puppet.json` (`/imagens/hero/puppet/<tier>/`). */
const itemFile = (src: string) => src.replace(/^\/imagens\/hero\//, '../../');

/** Quadrilátero com a caixa do item (em px do artboard), 100% preso ao osso, ligado na pose de repouso. */
function quadMesh(
  box: [number, number, number, number],
  size: [number, number],
  bone: string,
  bind: PuppetMesh['bind'][number],
): { mesh: PuppetMesh; rect: [number, number, number, number] } {
  const x0 = box[0] * size[0];
  const y0 = box[1] * size[1];
  const x1 = box[2] * size[0];
  const y1 = box[3] * size[1];
  return {
    rect: [x0, y0, x1 - x0, y1 - y0],
    mesh: {
      v: [x0, y0, x1, y0, x1, y1, x0, y1],
      uv: [0, 0, 1, 0, 1, 1, 0, 1],
      tri: [0, 1, 2, 0, 2, 3],
      w: [0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0],
      bones: [bone],
      bind: [bind],
    },
  };
}

/**
 * Veste os itens e acrescenta os parâmetros do ator ao boneco. Idempotente por chamada (use num boneco recém-carregado).
 * Item desconhecido, num espaço sem osso ou sem recorte é ignorado: o boneco original continua inteiro.
 */
export function prepareHeroPuppet(
  puppet: Puppet,
  opts: { level?: number; equipped?: HeroEquipped; wound?: HeroWound } = {},
): Puppet {
  // parâmetros do ator (sem arte nova)
  puppet.params = { ...puppet.params, foco: { default: 0 } };
  puppet.paramPose = { ...puppet.paramPose, foco: FOCO_POSE };

  const items = layersFor(opts.level ?? 1, opts.equipped ?? {}).filter((l) => l.z > 0);
  const wounds = woundLayers(opts.wound ?? 'none').filter((l) => l.key !== WORN_FACE_KEY);
  if (!items.length && !wounds.length) return puppet;

  const worlds = boneWorlds(puppet, evalPose(puppet, null, 0));
  const attach = (layer: HeroLayer, bone: string | undefined): PuppetDrawable[] => {
    const bind = bone ? worlds[bone] : undefined;
    if (!bone || !bind) return [];
    const { mesh, rect } = quadMesh(layer.box, puppet.size, bone, bind);
    puppet.images[layer.key] = [itemFile(layer.src), ...rect];
    return [{ id: layer.key, image: layer.key, opacity: 1, mesh }];
  };
  const drawables = items.flatMap((l) => attach(l, SLOT_BONE[l.key.split('-')[0] as HeroSlot]));

  // por cima da pintura do corpo, abaixo dos retalhos do rosto (já vêm na ordem z: capa, familiar, arma)
  let at = -1;
  puppet.draw.forEach((d, i) => {
    if (BODY_LAYERS.includes(d.id)) at = i;
  });
  puppet.draw.splice(at + 1, 0, ...drawables);
  // curativos por cima dos retalhos do rosto, acompanhando a cabeça
  puppet.draw.push(...wounds.flatMap((l) => attach(l, 'cabeca')));
  return puppet;
}

/** A assinatura dos itens: muda quando o equipamento muda (o boneco recarrega com a chave nova). */
export const equipmentSignature = (equipped: HeroEquipped): string =>
  Object.entries(equipped)
    .filter(([, id]) => !!id)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([slot, id]) => `${slot}:${id}`)
    .join(',');
