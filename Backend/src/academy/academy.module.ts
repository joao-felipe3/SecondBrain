import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AIModule } from '../ai/ai.module';
import { AcademyController } from './academy.controller';
import { AcademyPlannerService } from './academy-planner.service';
import { AcademyResearchService } from './academy-research.service';
import { AcademyService } from './academy.service';
import { AcademyTutorService } from './academy-tutor.service';
import { StudyTrack, StudyTrackSchema } from './study-track.schema';
import { StudyTutorMessage, StudyTutorMessageSchema } from './study-tutor-message.schema';

@Module({
  imports: [
    AIModule,
    MongooseModule.forFeature([
      { name: StudyTrack.name, schema: StudyTrackSchema },
      { name: StudyTutorMessage.name, schema: StudyTutorMessageSchema },
    ]),
  ],
  controllers: [AcademyController],
  providers: [AcademyService, AcademyPlannerService, AcademyResearchService, AcademyTutorService],
  exports: [AcademyService],
})
export class AcademyModule {}
