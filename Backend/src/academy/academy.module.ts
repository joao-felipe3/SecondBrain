import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AIModule } from '../ai/ai.module';
import { GamificationModule } from '../gamification/gamification.module';
import { NotesModule } from '../notes/notes.module';
import { PomodoroModule } from '../pomodoro/pomodoro.module';
import { ProjectsModule } from '../projects/projects.module';
import { SettingsModule } from '../settings/settings.module';
import { TaskStoreModule } from '../tasks/repositories/task-store.module';
import { TasksModule } from '../tasks/tasks.module';
import { AcademyController } from './academy.controller';
import { AcademyFlashcardsService } from './academy-flashcards.service';
import { AcademyFocusController } from './academy-focus.controller';
import { AcademyFocusService } from './academy-focus.service';
import { AcademyMasteryController } from './academy-mastery.controller';
import { AcademyMasteryService } from './academy-mastery.service';
import { AcademyNotesService } from './academy-notes.service';
import { AcademyPlannerService } from './academy-planner.service';
import { AcademyPracticeController } from './academy-practice.controller';
import { AcademyProjectController } from './academy-project.controller';
import { AcademyProjectListener } from './academy-project.listener';
import { AcademyProjectProgressService } from './academy-project-progress.service';
import { AcademyProjectService } from './academy-project.service';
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
    NotesModule,
    // o projeto de estudo (Fase 18, itens 26 a 29): a Academia conhece os projetos, e não o contrário
    PomodoroModule,
    ProjectsModule,
    SettingsModule,
    TaskStoreModule,
    TasksModule,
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
    AcademyProjectController,
  ],
  providers: [
    AcademyService,
    AcademyPlannerService,
    AcademyResearchService,
    AcademyTutorService,
    AcademyFlashcardsService,
    AcademyNotesService,
    AcademyQuizService,
    AcademyFocusService,
    AcademyMasteryService,
    AcademyProjectService,
    AcademyProjectProgressService,
    AcademyProjectListener,
  ],
  exports: [AcademyService, AcademyFlashcardsService, AcademyProjectService],
})
export class AcademyModule {}
