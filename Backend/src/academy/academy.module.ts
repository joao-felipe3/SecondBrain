import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AIModule } from '../ai/ai.module';
import { GamificationModule } from '../gamification/gamification.module';
import { AcademyController } from './academy.controller';
import { AcademyFlashcardsService } from './academy-flashcards.service';
import { AcademyFocusController } from './academy-focus.controller';
import { AcademyFocusService } from './academy-focus.service';
import { AcademyMasteryController } from './academy-mastery.controller';
import { AcademyMasteryService } from './academy-mastery.service';
import { AcademyPlannerService } from './academy-planner.service';
import { AcademyPracticeController } from './academy-practice.controller';
import { AcademyQuizService } from './academy-quiz.service';
import { AcademyResearchService } from './academy-research.service';
import { AcademyService } from './academy.service';
import { AcademyTutorService } from './academy-tutor.service';
import { StudyFlashcard, StudyFlashcardSchema } from './study-flashcard.schema';
import { StudyQuiz, StudyQuizSchema } from './study-quiz.schema';
import { StudySession, StudySessionSchema } from './study-session.schema';
import { StudyTrack, StudyTrackSchema } from './study-track.schema';
import { StudyTutorMessage, StudyTutorMessageSchema } from './study-tutor-message.schema';

@Module({
  imports: [
    AIModule,
    GamificationModule,
    MongooseModule.forFeature([
      { name: StudyTrack.name, schema: StudyTrackSchema },
      { name: StudyTutorMessage.name, schema: StudyTutorMessageSchema },
      { name: StudyFlashcard.name, schema: StudyFlashcardSchema },
      { name: StudyQuiz.name, schema: StudyQuizSchema },
      { name: StudySession.name, schema: StudySessionSchema },
    ]),
  ],
  controllers: [
    AcademyController,
    AcademyPracticeController,
    AcademyFocusController,
    AcademyMasteryController,
  ],
  providers: [
    AcademyService,
    AcademyPlannerService,
    AcademyResearchService,
    AcademyTutorService,
    AcademyFlashcardsService,
    AcademyQuizService,
    AcademyFocusService,
    AcademyMasteryService,
  ],
  exports: [AcademyService, AcademyFlashcardsService],
})
export class AcademyModule {}
