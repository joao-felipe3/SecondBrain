import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { RelationshipVaultService } from './relationship-vault.service';
import { RelationshipsController } from './relationships.controller';
import { RelationshipsService } from './relationships.service';
import { RelationshipNote, RelationshipNoteSchema } from './schemas/relationship-note.schema';
import { RelationshipPerson, RelationshipPersonSchema } from './schemas/relationship-person.schema';
import { RelationshipThread, RelationshipThreadSchema } from './schemas/relationship-thread.schema';
import { RelationshipVault, RelationshipVaultSchema } from './schemas/relationship-vault.schema';

const relationshipsFeature = MongooseModule.forFeature([
  { name: RelationshipVault.name, schema: RelationshipVaultSchema },
  { name: RelationshipPerson.name, schema: RelationshipPersonSchema },
  { name: RelationshipNote.name, schema: RelationshipNoteSchema },
  { name: RelationshipThread.name, schema: RelationshipThreadSchema },
]);

/**
 * Módulo de Relacionamentos — Quarto & Diário Trancado (Fase 20, ADR-052).
 * Isolado do jogo (zero GamificationModule), fora da memória/busca global e cifrado em repouso.
 */
@Module({
  imports: [relationshipsFeature],
  controllers: [RelationshipsController],
  providers: [RelationshipVaultService, RelationshipsService],
  exports: [RelationshipVaultService, RelationshipsService, relationshipsFeature],
})
export class RelationshipsModule {}
