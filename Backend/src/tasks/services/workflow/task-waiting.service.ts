import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { isDayKey } from '../../../routine/routine.util';
import { localDayKey } from '../../../gamification/rules/game-days.util';
import type { TaskPatch, TaskRecord } from '../../domain/task.types';
import type { EndWaitingDto, StartWaitingDto } from '../../dto/task/task-waiting.dto';
import { TaskRepository } from '../../repositories/task.repository';

const HOUR_MS = 60 * 60 * 1000;

/**
 * "Aguardando" (Fase 17B, item 24): a tarefa depende de alguém ou de algo. Enquanto espera ela fica fora do jogo, como a
 * da estante: não vence, não tira HP e não entra no plano. Mas continua no mural, com o dia de cobrar.
 */
@Injectable()
export class TaskWaitingService {
  constructor(private readonly tasks: TaskRepository) {}

  /** Chamar de novo troca de quem se espera ou o dia de cobrar, sem perder desde quando. */
  async start(id: string, { for: who, followUpOn, today }: StartWaitingDto): Promise<TaskRecord> {
    this.day(today);
    if (followUpOn) this.day(followUpOn);
    const task = await this.find(id);
    if (task.isConcluded) throw new BadRequestException('Esta tarefa já foi concluída.');
    if (task.recurringRule || task.parentRecurringId) {
      throw new BadRequestException('Hábito não espera por ninguém: pule a vez ou pause o hábito.');
    }
    if (task.shelf && task.shelf !== 'waiting') {
      throw new BadRequestException('Esta tarefa está guardada. Traga ela de volta antes.');
    }
    return this.save(id, {
      shelf: 'waiting',
      waiting: {
        for: who,
        since: task.waiting?.since ?? today,
        ...(followUpOn ? { followUpOn } : {}),
      },
      late: false,
    });
  }

  /** Volta ao jogo. O prazo que passou durante a espera vira hoje: o atraso não foi da pessoa, nem conta como adiar. */
  async end(id: string, { today, tzOffsetMinutes = 0 }: EndWaitingDto): Promise<TaskRecord> {
    this.day(today);
    const task = await this.find(id);
    if (task.shelf !== 'waiting') return task;
    const overdue = task.deadline && localDayKey(task.deadline, tzOffsetMinutes) < today;
    return this.save(id, {
      shelf: null,
      waiting: null,
      ...(overdue
        ? { deadline: new Date(Date.parse(`${today}T12:00:00.000Z`) + tzOffsetMinutes * (HOUR_MS / 60)) }
        : {}),
    });
  }

  private async find(id: string): Promise<TaskRecord> {
    const task = await this.tasks.findById(id);
    if (!task) throw new NotFoundException('Esta tarefa não existe mais.');
    return task;
  }

  private async save(id: string, patch: TaskPatch): Promise<TaskRecord> {
    const saved = await this.tasks.update(id, patch);
    if (!saved) throw new NotFoundException('Esta tarefa não existe mais.');
    return saved;
  }

  private day(value: string): void {
    if (!isDayKey(value)) throw new BadRequestException('O dia precisa ser AAAA-MM-DD.');
  }
}
