import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { NotesService } from '../../notes/notes.service';
import { ensureRoutineProject } from '../../projects/domain/routine-project';
import { BrainDumpChangedEvent, DomainEventBus, DomainEvents } from '../../shared/events';
import { ProjectRepository } from '../../projects/repositories/project.repository';
import { TaskRepository } from '../../tasks/repositories/task.repository';
import { ConvertBrainDumpDto, CreateBrainDumpDto } from '../dto/cognitive.dto';
import { BRAIN_DUMP_MAX, BrainDumpItem, type BrainDumpStatus } from '../schemas/brain-dump-item.schema';

const DUPLICATE_KEY = 11000;
const TASK_NAME_MAX = 140;

/** A primeira linha dá o nome (num link compartilhado, é o título da página); o texto inteiro fica na descrição. */
function taskTextOf(text: string): { name: string; description?: string } {
  const name = text.split('\n', 1)[0].trim().slice(0, TASK_NAME_MAX);
  return name === text ? { name } : { name, description: text };
}

@Injectable()
export class BrainDumpService {
  constructor(
    @InjectModel(BrainDumpItem.name)
    private readonly dumpModel: Model<BrainDumpItem>,
    private readonly tasks: TaskRepository,
    private readonly notes: NotesService,
    private readonly projects: ProjectRepository,
    private readonly events: DomainEventBus,
  ) {}

  private changed(userId: string, id: string, deleted = false) {
    this.events.publish(DomainEvents.BrainDumpChanged, new BrainDumpChangedEvent(userId, id, deleted));
  }

  async list(userId: string, status?: string) {
    const query: Record<string, unknown> = { userId };
    if (status && ['inbox', 'converted', 'archived'].includes(status)) {
      query.status = { $eq: status };
    }

    const [items, inboxCount, parkingLotCount, convertedCount] = await Promise.all([
      this.dumpModel.find(query).sort({ createdAt: -1 }).limit(80).lean().exec(),
      this.dumpModel.countDocuments({ userId, status: 'inbox' }),
      this.dumpModel.countDocuments({ userId, status: 'archived' }),
      this.dumpModel.countDocuments({ userId, status: 'converted' }),
    ]);

    return {
      items,
      counts: {
        inbox: inboxCount,
        parkingLot: parkingLotCount,
        converted: convertedCount,
      },
    };
  }

  async create(userId: string, dto: CreateBrainDumpDto) {
    const text = dto.text?.trim() ?? '';
    if (!text) {
      throw new BadRequestException('Informe um pensamento para capturar.');
    }

    const captured = dto.capturedAt ? new Date(dto.capturedAt).getTime() : NaN;
    const entry = {
      userId,
      text: text.slice(0, BRAIN_DUMP_MAX),
      source: dto.source ?? 'manual',
      status: 'inbox' as const,
      convertedToType: null,
      convertedToId: null,
      convertedAt: null,
      ...(dto.clientId ? { clientId: dto.clientId } : {}),
      ...(captured < Date.now() ? { createdAt: new Date(captured) } : {}),
    };
    try {
      const created = (await this.dumpModel.create(entry)).toObject();
      this.changed(userId, String(created._id));
      return created;
    } catch (error) {
      // o mesmo pensamento reenviado porque a resposta se perdeu
      const repeated =
        dto.clientId && (error as { code?: number })?.code === DUPLICATE_KEY
          ? await this.dumpModel.findOne({ userId, clientId: { $eq: dto.clientId } }).lean()
          : null;
      if (!repeated) throw error;
      return repeated;
    }
  }

  async remove(userId: string, id: string) {
    if (!Types.ObjectId.isValid(id)) {
      throw new BadRequestException('ID de captura inválido.');
    }
    const res = await this.dumpModel.deleteOne({ _id: id, userId }).exec();
    const deleted = (res.deletedCount ?? 0) > 0;
    if (deleted) this.changed(userId, id, true);
    return { deleted };
  }

  private async projectFor(projectId?: string): Promise<string> {
    if (!projectId) return (await ensureRoutineProject(this.projects)).id;
    const found = Types.ObjectId.isValid(projectId) && (await this.projects.exists(projectId));
    if (!found) throw new NotFoundException('Este projeto não existe mais. Escolha outro.');
    return projectId;
  }

  async convert(userId: string, id: string, dto: ConvertBrainDumpDto) {
    if (!Types.ObjectId.isValid(id)) {
      throw new BadRequestException('ID de captura inválido.');
    }

    const existing = await this.dumpModel.findOne({ _id: id, userId }).lean().exec();
    if (!existing) {
      throw new NotFoundException('Item da Caixa de Descarga não encontrado.');
    }

    if (
      existing.status === 'converted' ||
      (dto.target === 'parking-lot' && existing.status === 'archived')
    ) {
      return {
        item: existing,
        createdId: existing.convertedToId,
        target: existing.convertedToType,
        alreadyConverted: true,
      };
    }

    let createdId: string | null = null;
    let nextStatus: BrainDumpStatus = 'converted';

    if (dto.target === 'task') {
      // sem projeto pedido, vai para o Cotidiano, como a tarefa avulsa criada no mural
      const project = await this.projectFor(dto.projectId?.trim());
      const createdTask = await this.tasks.create({
        userId,
        ...taskTextOf(existing.text),
        deadline:
          dto.deadline === null
            ? null
            : dto.deadline
              ? new Date(dto.deadline)
              : new Date(Date.now() + 86_400_000),
        pomodorosPlanned: 1,
        difficult: 2,
        priority: 2,
        kind: 'quest',
        status: 'todo',
        kanbanOrder: 0,
        isConcluded: false,
        late: false,
        recurrency: 'no-recurrence',
        isRecurringInstance: false,
        recurringState: 'pending',
        project,
      });
      createdId = String(createdTask.id || createdTask._id);
    } else if (dto.target === 'note') {
      createdId = await this.notes.addFromDump(userId, {
        id: String(existing._id),
        text: existing.text,
        projectId: dto.projectId?.trim() || null,
      });
    } else {
      nextStatus = 'archived';
      createdId = String(existing._id);
    }

    const updated = await this.dumpModel
      .findOneAndUpdate(
        { _id: id, userId },
        {
          $set: {
            status: nextStatus,
            convertedToType: dto.target,
            convertedToId: createdId,
            convertedAt: new Date(),
          },
        },
        { returnDocument: 'after' },
      )
      .lean()
      .exec();
    this.changed(userId, id);

    return {
      item: updated,
      createdId,
      target: dto.target,
      alreadyConverted: false,
    };
  }
}
