import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AIModule } from '../ai/ai.module';
import { GamificationModule } from '../gamification/gamification.module';
import { RoutineModule } from '../routine/routine.module';
import { SettingsModule } from '../settings/settings.module';
import { RelationshipCareGiftsController } from './relationship-care-gifts.controller';
import { RelationshipCareGiftsService } from './relationship-care-gifts.service';
import { RelationshipDatesTimeController } from './relationship-dates-time.controller';
import { RelationshipDatesTimeService } from './relationship-dates-time.service';
import { RelationshipJournalController } from './relationship-journal.controller';
import { RelationshipJournalService } from './relationship-journal.service';
import { RelationshipResearchController } from './relationship-research.controller';
import { RelationshipResearchService } from './relationship-research.service';
import { RelationshipVaultService } from './relationship-vault.service';
import { RelationshipsController } from './relationships.controller';
import { RelationshipsService } from './relationships.service';
import {
  RelationshipAgreement,
  RelationshipAgreementSchema,
} from './schemas/relationship-agreement.schema';
import {
  RelationshipCareItem,
  RelationshipCareItemSchema,
} from './schemas/relationship-care-item.schema';
import {
  RelationshipDateIdea,
  RelationshipDateIdeaSchema,
} from './schemas/relationship-date-idea.schema';
import { RelationshipDate, RelationshipDateSchema } from './schemas/relationship-date.schema';
import { RelationshipGift, RelationshipGiftSchema } from './schemas/relationship-gift.schema';
import { RelationshipMoment, RelationshipMomentSchema } from './schemas/relationship-moment.schema';
import { RelationshipNote, RelationshipNoteSchema } from './schemas/relationship-note.schema';
import { RelationshipPerson, RelationshipPersonSchema } from './schemas/relationship-person.schema';
import {
  RelationshipProtectedBlock,
  RelationshipProtectedBlockSchema,
} from './schemas/relationship-protected-block.schema';
import {
  RelationshipReflection,
  RelationshipReflectionSchema,
} from './schemas/relationship-reflection.schema';
import { RelationshipThread, RelationshipThreadSchema } from './schemas/relationship-thread.schema';
import { RelationshipVault, RelationshipVaultSchema } from './schemas/relationship-vault.schema';

const relationshipsFeature = MongooseModule.forFeature([
  { name: RelationshipVault.name, schema: RelationshipVaultSchema },
  { name: RelationshipPerson.name, schema: RelationshipPersonSchema },
  { name: RelationshipNote.name, schema: RelationshipNoteSchema },
  { name: RelationshipThread.name, schema: RelationshipThreadSchema },
  { name: RelationshipCareItem.name, schema: RelationshipCareItemSchema },
  { name: RelationshipDate.name, schema: RelationshipDateSchema },
  { name: RelationshipGift.name, schema: RelationshipGiftSchema },
  { name: RelationshipDateIdea.name, schema: RelationshipDateIdeaSchema },
  { name: RelationshipProtectedBlock.name, schema: RelationshipProtectedBlockSchema },
  { name: RelationshipMoment.name, schema: RelationshipMomentSchema },
  { name: RelationshipReflection.name, schema: RelationshipReflectionSchema },
  { name: RelationshipAgreement.name, schema: RelationshipAgreementSchema },
]);

/**
 * Módulo de Relacionamentos — Quarto & Diário Trancado (Fase 20, ADR-052).
 * Isolado do jogo (zero eventos ou escrita em Gamification; leitura opcional de Energia Fase 14),
 * fora da memória/busca global e cifrado em repouso.
 */
@Module({
  imports: [relationshipsFeature, RoutineModule, GamificationModule, AIModule, SettingsModule],
  controllers: [
    RelationshipsController,
    RelationshipCareGiftsController,
    RelationshipDatesTimeController,
    RelationshipJournalController,
    RelationshipResearchController,
  ],
  providers: [
    RelationshipVaultService,
    RelationshipsService,
    RelationshipCareGiftsService,
    RelationshipDatesTimeService,
    RelationshipJournalService,
    RelationshipResearchService,
  ],
  exports: [
    RelationshipVaultService,
    RelationshipsService,
    RelationshipCareGiftsService,
    RelationshipDatesTimeService,
    RelationshipJournalService,
    RelationshipResearchService,
    relationshipsFeature,
  ],
})
export class RelationshipsModule {}
