import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { PomodoroSession, PomodoroSessionSchema } from './pomodoro-session.schema';
import { PomodoroService } from './pomodoro.service';
import { PomodoroController } from './pomodoro.controller';

/** Dono da coleção das sessões; quem precisa lê-la importa este módulo (Fase 7, B-02). */
const pomodoroFeature = MongooseModule.forFeature([
  { name: PomodoroSession.name, schema: PomodoroSessionSchema },
]);

@Module({
  imports: [pomodoroFeature],
  controllers: [PomodoroController],
  providers: [PomodoroService],
  exports: [PomodoroService, pomodoroFeature],
})
export class PomodoroModule {}
