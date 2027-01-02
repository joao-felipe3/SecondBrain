import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

export const PARTNER_LIMITS = {
  name: 40,
  lines: 30,
  line: 160,
  chapters: 5,
  chapter: 2000,
  sheet: 400_000,
} as const;
/** Lado do quadro das folhas: o mesmo dos personagens da história. */
export const PARTNER_FRAME = 128;

export interface PartnerSheet {
  sheet: string;
  frames: number;
  fps: number;
}

/** Um acessório que se põe e tira (uma flor no cabelo): só a peça, em fundo transparente, no mesmo quadro de cada imagem. */
export interface PartnerAccessory {
  name: string;
  avatar: string;
  face: string;
  portrait: string;
  idle: string;
  gesture: string;
  draw?: string;
  gather?: string;
  sit?: string;
  walk?: string;
  ending?: string;
}

/** As imagens vêm embutidas (`data:image/webp;base64,…`): nenhuma vira arquivo público do site. */
export interface PartnerArt {
  /** pintura de corpo inteiro, como a do herói */
  avatar: string;
  /** o rosto da pintura, quadrado */
  face: string;
  /** retrato em pixel art da caixa de fala */
  portrait: string;
  idle: PartnerSheet;
  gesture: PartnerSheet;
  anchor: { x: number; y: number; width: number; height: number };
  /** da cartógrafa, todos opcionais: desenhar no caderno, colher, sentar perto do fogo, andar e a volta para casa */
  draw?: PartnerSheet;
  gather?: PartnerSheet;
  sit?: PartnerSheet;
  walk?: PartnerSheet;
  ending?: string;
  accessory?: PartnerAccessory;
}

/**
 * Alguém querido da pessoa como personagem da campanha (ADR-053). Nome, falas e imagens ficam só aqui: o repositório é
 * público, e a arte retrata alguém de verdade.
 */
@Schema({ collection: 'partner_characters', versionKey: false, timestamps: true })
export class PartnerCharacter {
  @Prop({ type: String, required: true, unique: true })
  userId!: string;

  @Prop({ type: String, required: true, maxlength: PARTNER_LIMITS.name })
  name!: string;

  /** Falas escritas pela pessoa. Vazio: o app usa as dele. */
  @Prop({ type: [String], default: [] })
  lines!: string[];

  /** As conversas da campanha reescritas pela pessoa, na ordem. Em branco: o app usa a dele. */
  @Prop({ type: [String], default: undefined })
  story?: string[];

  /** O acessório da arte está posto. */
  @Prop({ type: Boolean, default: false })
  wearing!: boolean;

  @Prop({ type: Object, required: true })
  art!: PartnerArt;
}

export const PartnerCharacterSchema = SchemaFactory.createForClass(PartnerCharacter);
