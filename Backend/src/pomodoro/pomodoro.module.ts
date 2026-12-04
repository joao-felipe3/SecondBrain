import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { PomodoroSession, PomodoroSessionSchema } from './pomodoro-session.schema';
import { PomodoroService } from './pomodoro.service';
import { PomodoroController } from './pomodoro.controller';

@Module({
  imports: [MongooseModule.forFeature([{ name: PomodoroSession.name, schema: PomodoroSessionSchema }])],
  controllers: [PomodoroController],
  providers: [PomodoroService],
  exports: [PomodoroService],
})
export class PomodoroModule {}
