import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { PartnerCharacterController } from './partner-character.controller';
import { PartnerCharacter, PartnerCharacterSchema } from './partner-character.schema';
import { PartnerCharacterService } from './partner-character.service';

@Module({
  imports: [
    MongooseModule.forFeature([{ name: PartnerCharacter.name, schema: PartnerCharacterSchema }]),
  ],
  controllers: [PartnerCharacterController],
  providers: [PartnerCharacterService],
})
export class PartnerCharacterModule {}
