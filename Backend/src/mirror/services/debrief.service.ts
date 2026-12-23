import { BadRequestException, ConflictException, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { localDayKey } from '../../gamification/rules/game-days.util';
import { CharacterService } from '../../gamification/services/character.service';
import { dayBounds } from '../../journal/rules/journal.util';
import { JournalService, type TaskStory } from '../../journal/services/journal.service';
import { TaskHistoryService, type TaskEntry } from '../../journal/services/task-history.service';
import { SettingsService } from '../../settings/settings.service';
import { TaskRepository } from '../../tasks/repositories/task.repository';
import type { DebriefAnswerDto } from '../dto/mirror.dto';
import {
  deviationOf,
  questionsFor,
  weightOf,
  type Deviation,
  type Question,
} from '../rules/debrief.util';
import { Debrief } from '../schemas/debrief.schema';

const DUPLICATE_KEY = 11000;

export interface Conversation {
  day: string;
  deviation: Deviation;
  questions: Question[];
  story: TaskStory;
}

interface Candidate extends Conversation {
  entry: TaskEntry;
  weight: number;
}

/** A conversa curta do "Encerrar o dia": no máximo uma por dia, só quando algo fugiu do plano (itens 11 a 14, 17 e 20). */
@Injectable()
export class DebriefService {
  constructor(
    @InjectModel(Debrief.name) private readonly debriefs: Model<Debrief>,
    private readonly journal: JournalService,
    private readonly history: TaskHistoryService,
    private readonly tasks: TaskRepository,
    private readonly settings: SettingsService,
    private readonly character: CharacterService,
  ) {}

  async conversation(userId: string, forDay?: string): Promise<Conversation | null> {
    const { debriefEnabled } = await this.settings.getSettings(userId);
    if (debriefEnabled === false) return null;
    const day = forDay ?? localDayKey(new Date(), await this.character.tzOf(userId));
    if (await this.debriefs.exists({ userId: { $eq: userId }, day: { $eq: day } })) return null;
    const best = (await this.candidates(userId, day)).sort((a, b) => b.weight - a.weight)[0];
    if (!best) return null;
    const { deviation, questions, story } = best;
    return { day, deviation, questions, story };
  }

  async answer(userId: string, body: DebriefAnswerDto): Promise<{ saved: true }> {
    const chosen = (await this.candidates(userId, body.day)).find(
      ({ story }) => story.task.id === body.taskId,
    );
    if (!chosen) throw new BadRequestException('Não há conversa sobre esta tarefa neste dia.');
    const { bottleneck = null, worked = null, estimate = null, fix = null } = body;
    const { minutes, plannedMinutes, postponeCount } = chosen.story;
    try {
      await this.debriefs.create({
        userId,
        taskId: body.taskId,
        day: body.day,
        skipped: ![bottleneck, worked, estimate, fix].some(Boolean),
        bottleneck,
        worked,
        estimate,
        fix,
        facts: chosen.entry.facts ?? null,
        minutes,
        plannedMinutes,
        postponeCount,
      });
    } catch (error) {
      if ((error as { code?: number })?.code !== DUPLICATE_KEY) throw error;
      throw new ConflictException('A conversa deste dia já foi respondida.');
    }
    return { saved: true };
  }

  /** As tarefas concluídas no dia que fugiram do plano e ainda não tiveram conversa. */
  private async candidates(userId: string, day: string): Promise<Candidate[]> {
    const { start, end } = dayBounds(day, day, await this.character.tzOf(userId));
    const done = await this.history.between(userId, 'completed', start, end);
    const entries = new Map(done.map((entry) => [entry.taskId, entry]));
    if (!entries.size) return [];
    const ids = [...entries.keys()];
    const [tasks, talked] = await Promise.all([
      this.tasks.find({ ids }),
      this.debriefs.distinct('taskId', { userId: { $eq: userId }, taskId: { $in: ids } }),
    ]);
    // manutenção não tem conversa; e a tarefa pode ter sido reaberta ou apagada depois
    const open = tasks.filter(
      (task) => task.isConcluded && task.kind !== 'upkeep' && !talked.includes(task.id),
    );
    const found = await Promise.all(
      open.map(async (task): Promise<Candidate | null> => {
        const story = await this.journal.story(userId, task.id);
        const deviation = deviationOf(story);
        if (!deviation) return null;
        const entry = entries.get(task.id)!;
        const weight = weightOf(deviation, story);
        return { day, deviation, questions: questionsFor(deviation), story, entry, weight };
      }),
    );
    return found.filter((candidate): candidate is Candidate => candidate !== null);
  }
}
