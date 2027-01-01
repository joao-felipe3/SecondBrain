import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import type { SavePartnerCharacterDto } from './partner-character.dto';
import { PartnerCharacter, type PartnerArt } from './partner-character.schema';

export interface PartnerCharacterView {
  name: string;
  lines: string[];
  wearing: boolean;
  art: PartnerArt;
}

@Injectable()
export class PartnerCharacterService {
  constructor(@InjectModel(PartnerCharacter.name) private readonly partners: Model<PartnerCharacter>) {}

  async find(userId: string): Promise<PartnerCharacterView | null> {
    const found = await this.partners.findOne({ userId }).lean();
    return (
      found && {
        name: found.name,
        lines: found.lines,
        wearing: !!found.wearing,
        art: found.art,
      }
    );
  }

  /** O que não vier continua como está; a primeira gravação precisa da arte. */
  async save(userId: string, body: SavePartnerCharacterDto): Promise<PartnerCharacterView> {
    const name = body.name.trim();
    if (!name) throw new BadRequestException('Dê um nome ao personagem.');
    if (!body.art && !(await this.partners.exists({ userId })))
      throw new BadRequestException('Escolha primeiro o arquivo do personagem.');
    const lines = body.lines?.map((line) => line.trim()).filter(Boolean);
    // sem acessório, o campo nem entra: o banco guardaria `null`
    const { accessory, ...art } = body.art ?? {};
    await this.partners.updateOne(
      { userId },
      {
        $set: {
          name,
          ...(lines ? { lines } : {}),
          ...(body.wearing === undefined ? {} : { wearing: body.wearing }),
          ...(body.art ? { art: accessory ? { ...art, accessory } : art } : {}),
        },
      },
      { upsert: true },
    );
    return (await this.find(userId))!;
  }

  async remove(userId: string): Promise<void> {
    await this.partners.deleteOne({ userId });
  }
}
