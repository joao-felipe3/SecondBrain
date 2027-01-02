import { Module } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { TasksModule } from './tasks/tasks.module';
import { ProjectsModule } from './projects/projects.module';
import { TraceabilityModule } from './traceability/traceability.module';
import { SettingsModule } from './settings/settings.module';
import { TemplatesModule } from './templates/templates.module';
import { PomodoroModule } from './pomodoro/pomodoro.module';
import { RoutineModule } from './routine/routine.module';
import { PlayerModule } from './player/player.module';
import { AIModule } from './ai/ai.module';
import { GamificationModule } from './gamification/gamification.module';
import { RpgModule } from './rpg/rpg.module';
import { CombatModule } from './combat/combat.module';
import { NotificationsPushModule } from './notifications-push/notifications-push.module';
import { ClosedAppNoticesModule } from './closed-app-notices/closed-app-notices.module';
import { ChroniclesModule } from './chronicles/chronicles.module';
import { AdventureModule } from './adventure/adventure.module';
import { MonitoringModule } from './monitoring/monitoring.module';
import { CognitiveModule } from './cognitive/cognitive.module';
import { RecoveryModule } from './recovery/recovery.module';
import { BackupModule } from './backup/backup.module';
import { HeartbeatModule } from './heartbeat/heartbeat.module';
import { DataExportModule } from './data-export/data-export.module';
import { DataResetModule } from './data-reset/data-reset.module';
import { AbsenceModule } from './absence/absence.module';
import { DueItemsModule } from './due-items/due-items.module';
import { LifeAreasModule } from './life-areas/life-areas.module';
import { NotesModule } from './notes/notes.module';
import { PartnerCharacterModule } from './partner-character/partner-character.module';
import { OutsideModule } from './outside/outside.module';
import { AcademyModule } from './academy/academy.module';
import { NutritionModule } from './nutrition/nutrition.module';
import { TrainingModule } from './training/training.module';
import { RelationshipsModule } from './relationships/relationships.module';
import { WeekPrioritiesModule } from './week-priorities/week-priorities.module';
import { RemindersModule } from './reminders/reminders.module';
import { WellbeingModule } from './wellbeing/wellbeing.module';
import { VitalAlertsModule } from './vital-alerts/vital-alerts.module';
import { MongooseModule } from '@nestjs/mongoose';
import { databaseName } from './config/database';
import { validateEnv } from './config/env';
import { MongooseValidationFilter } from './common/filters/mongoose-validation.filter';
import { HealthController } from './common/http/health.controller';
import { DomainErrorFilter } from './common/filters/domain-error.filter';
import { DomainEventsModule } from './shared/events/domain-events.module';
import { JournalModule } from './journal/journal.module';
import { MirrorModule } from './mirror/mirror.module';
import { EvolutionModule } from './evolution/evolution.module';
import { ProgressModule } from './progress/progress.module';
import { AuthModule } from './shared/auth/auth.module';
import { CacheModule } from './shared/cache/cache.module';
import { JobsModule } from './shared/jobs/jobs.module';
import { AbsenceCalendarModule } from './shared/absence/absence-calendar.module';
import { ProtectedWindowModule } from './shared/protected-window/protected-window.module';
import { AppChangesModule } from './shared/app-changes/app-changes.module';
import { LiveUpdatesModule } from './shared/live/live-updates.module';

function assertLocalMongoUriInTest(uri: string | undefined): void {
  if (process.env.NODE_ENV !== 'test') return;
  const isLocal =
    typeof uri === 'string' && /^mongodb:\/\/(127\.0\.0\.1|localhost)(:\d+)?(\/|\?|$)/i.test(uri);
  if (!isLocal) {
    throw new Error(
      `[SAFETY] Refusing to connect to non-local MongoDB URI during tests (received host outside 127.0.0.1/localhost).`,
    );
  }
}

@Module({
  imports: [
    // um evento pode ter mais de 10 ouvintes (`task.completed` tem 11): acima do teto, a biblioteca acusa vazamento
    EventEmitterModule.forRoot({ maxListeners: 30 }),
    ConfigModule.forRoot({
      isGlobal: true, // permite usar sem precisar importar em outros módulos
      ignoreEnvFile: process.env.NODE_ENV === 'test',
      // obrigatórias barram a subida; números inválidos e variáveis sem uso viram aviso (src/config/env.ts)
      validate: validateEnv,
    }),
    AuthModule,
    MongooseModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => {
        const uri = configService.get<string>('MONGODB_URI');
        assertLocalMongoUriInTest(uri);
        return {
          uri,
          dbName: databaseName(uri ?? ''),
          // Endurecer conexao para Atlas em redes instaveis.
          maxPoolSize: Number(configService.get('MONGODB_MAX_POOL_SIZE') || 10),
          minPoolSize: Number(configService.get('MONGODB_MIN_POOL_SIZE') || 1),
          serverSelectionTimeoutMS: Number(
            configService.get('MONGODB_SERVER_SELECTION_TIMEOUT_MS') || 8000,
          ),
          connectTimeoutMS: Number(configService.get('MONGODB_CONNECT_TIMEOUT_MS') || 10000),
          socketTimeoutMS: Number(configService.get('MONGODB_SOCKET_TIMEOUT_MS') || 120000),
          maxIdleTimeMS: Number(configService.get('MONGODB_MAX_IDLE_TIME_MS') || 60000),
          waitQueueTimeoutMS: Number(configService.get('MONGODB_WAIT_QUEUE_TIMEOUT_MS') || 20000),
          heartbeatFrequencyMS: Number(configService.get('MONGODB_HEARTBEAT_FREQUENCY_MS') || 5000),
          retryWrites: true,
          w: 'majority',
          family: 4, // Force IPv4

          // Mongoose retry
          retryAttempts: 3,
          retryDelay: 2000,
        };
      },
    }),
    // barramento de eventos de domínio e registro de falhas dos ouvintes (Fase 7, item 1)
    DomainEventsModule,
    // trabalhos em segundo plano e o registro do que o app mudou (Fase 16, ADR-033)
    JobsModule,
    AppChangesModule,
    AbsenceCalendarModule,
    ProtectedWindowModule,
    // cache das leituras e avisos ao vivo (Fase 7, Onda C)
    CacheModule,
    LiveUpdatesModule,

    TasksModule,
    ProjectsModule,
    TraceabilityModule,
    SettingsModule,
    TemplatesModule,
    PomodoroModule,
    RoutineModule,
    PlayerModule,
    AIModule,
    GamificationModule,
    RpgModule,
    CombatModule,
    NotificationsPushModule,
    ChroniclesModule,
    MonitoringModule,
    JournalModule,
    MirrorModule,
    EvolutionModule,
    ProgressModule,
    AdventureModule,
    CognitiveModule,
    VitalAlertsModule,
    RecoveryModule,
    WellbeingModule,
    BackupModule,
    HeartbeatModule,
    DataExportModule,
    DataResetModule,
    RemindersModule,
    ClosedAppNoticesModule,
    AbsenceModule,
    WeekPrioritiesModule,
    LifeAreasModule,
    DueItemsModule,
    NotesModule,
    PartnerCharacterModule,
    OutsideModule,
    AcademyModule,
    NutritionModule,
    TrainingModule,
    RelationshipsModule,
  ],
  controllers: [HealthController],
  // erro de validação do Mongoose responde 400, não 500; erro do domínio vira o status do seu tipo (B-07)
  providers: [
    { provide: APP_FILTER, useClass: MongooseValidationFilter },
    { provide: APP_FILTER, useClass: DomainErrorFilter },
  ],
})
export class AppModule {}
