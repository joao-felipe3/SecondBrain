import { InjectModel } from '@nestjs/mongoose';
import { TaskDocument } from '../tasks/schemas/task.schema';
import { Injectable, BadRequestException } from '@nestjs/common';
import { Model, Types } from 'mongoose';
import { CreateProjectDto } from './dto/create-project.dto';
import { UpdateProjectDto } from './dto/update-project.dto';
import { ProjectDocument } from './schemas/project.schema';
import type { GanttDataResponse } from './dto/gantt.dto';
import type { PertDiagramDataResponse } from './dto/pert-diagram.dto';
import { GanttService, PertDiagramService } from './services/visualization';
import { ProjectStatsService } from './services/execution';

@Injectable()
export class ProjectsService {
  constructor(
    @InjectModel('Project')
    private readonly projectModel: Model<ProjectDocument>,
    @InjectModel('Task') private readonly taskModel: Model<TaskDocument>,
    private readonly ganttService: GanttService,
    private readonly pertDiagramService: PertDiagramService,
    private readonly projectStatsService: ProjectStatsService,
  ) {}

  async getGanttData(
    projectId: string,
    options?: { includeCompleted?: boolean },
  ): Promise<GanttDataResponse> {
    return this.ganttService.getGanttData(projectId, options);
  }

  async getPertDiagramData(
    projectId: string,
    options?: { includeCompleted?: boolean },
  ): Promise<PertDiagramDataResponse> {
    return this.pertDiagramService.getPertDiagramData(projectId, options);
  }

  async getTasksForProject(projectId: string): Promise<TaskDocument[]> {
    if (
      !projectId ||
      projectId === 'null' ||
      projectId === 'undefined' ||
      !Types.ObjectId.isValid(projectId)
    ) {
      throw new BadRequestException(`ID inválido: ${projectId}`);
    }
    return this.taskModel.find({ project: projectId }).exec();
  }

  async create(dto: CreateProjectDto): Promise<ProjectDocument> {
    const created = new this.projectModel(dto);
    return await created.save();
  }

  /**
   * O projeto padrão das tarefas do dia a dia ("lavar a louça"): um só, criado na primeira vez que é pedido.
   * Não tem prazo de verdade, ondas nem WBS; as telas de metas o escondem.
   */
  async ensureRoutineProject(): Promise<ProjectDocument> {
    const now = new Date();
    const farAway = new Date(now);
    farAway.setFullYear(farAway.getFullYear() + 100);
    const project = await this.projectModel
      .findOneAndUpdate(
        { kind: 'routine' },
        {
          $setOnInsert: {
            kind: 'routine',
            name: 'Cotidiano',
            description: 'Tarefas do dia a dia, sem prazo próprio.',
            color: '#8a6d3b',
            startDate: now,
            deadline: farAway,
            plannedHours: 0,
            shortTermGoal: '-',
            midTermGoal: '-',
            longTermGoal: '-',
            status: 'active',
          },
        },
        { upsert: true, new: true, setDefaultsOnInsert: true },
      )
      .exec();
    return project;
  }

  async findAll(): Promise<ProjectDocument[]> {
    return await this.projectModel.find().exec();
  }

  async findOne(id: string): Promise<ProjectDocument | null> {
    if (!id || id === 'null' || id === 'undefined' || !Types.ObjectId.isValid(id)) {
      throw new BadRequestException(`ID inválido: ${id}`);
    }
    return await this.projectModel.findById(new Types.ObjectId(id)).exec();
  }

  async update(id: string, dto: UpdateProjectDto): Promise<ProjectDocument | null> {
    if (!id || id === 'null' || id === 'undefined' || !Types.ObjectId.isValid(id)) {
      throw new BadRequestException(`ID inválido: ${id}`);
    }
    const project = await this.projectModel.findById(new Types.ObjectId(id)).exec();
    if (!project) return null;

    Object.assign(project, dto);
    return await project.save();
  }

  async remove(id: string): Promise<boolean> {
    if (!id || id === 'null' || id === 'undefined' || !Types.ObjectId.isValid(id)) {
      throw new BadRequestException(`ID inválido: ${id}`);
    }
    const result = await this.projectModel.findByIdAndDelete(new Types.ObjectId(id)).exec();
    return result !== null;
  }

  async removeWithOptions(
    id: string,
    deleteTasks: boolean,
  ): Promise<{ deleted: boolean; tasksAffected: number }> {
    if (!id || id === 'null' || id === 'undefined' || !Types.ObjectId.isValid(id)) {
      throw new BadRequestException(`ID inválido: ${id}`);
    }

    const projectObjectId = new Types.ObjectId(id);
    const project = await this.projectModel.findById(projectObjectId).exec();
    if (!project) return { deleted: false, tasksAffected: 0 };
    if (project.kind === 'routine') {
      throw new BadRequestException(
        'O projeto Cotidiano é o padrão das tarefas avulsas e não pode ser apagado.',
      );
    }

    const tasks = await this.taskModel.find({ project: projectObjectId }).exec();
    const tasksAffected = tasks.length;

    if (deleteTasks) {
      await this.taskModel.deleteMany({ project: projectObjectId }).exec();
    } else {
      await this.taskModel.updateMany({ project: projectObjectId }, { $unset: { project: '' } }).exec();
    }

    const result = await this.projectModel.findByIdAndDelete(projectObjectId).exec();
    return { deleted: result !== null, tasksAffected };
  }

  async incrementHoursWorked(id: string, hours: number): Promise<ProjectDocument> {
    if (!id || id === 'null' || id === 'undefined' || !Types.ObjectId.isValid(id)) {
      throw new BadRequestException(`ID inválido: ${id}`);
    }
    return this.projectStatsService.incrementHoursWorked(id, hours);
  }

  async addTaskToProject(projectId: string, taskId: string): Promise<void> {
    const projId = Types.ObjectId.isValid(projectId) ? new Types.ObjectId(projectId) : projectId;
    const tId = Types.ObjectId.isValid(taskId) ? new Types.ObjectId(taskId) : taskId;
    await this.projectModel
      .findByIdAndUpdate(projId, { $addToSet: { tasks: tId } }, { new: true })
      .exec();
  }

  async removeTaskFromProject(projectId: string, taskId: string): Promise<void> {
    const projId = Types.ObjectId.isValid(projectId) ? new Types.ObjectId(projectId) : projectId;
    const tId = Types.ObjectId.isValid(taskId) ? new Types.ObjectId(taskId) : taskId;
    await this.projectModel.findByIdAndUpdate(projId, { $pull: { tasks: tId } }, { new: true }).exec();
  }

  async moveTaskToProject(taskId: string, oldProjectId: string, newProjectId: string): Promise<void> {
    if (oldProjectId) {
      await this.removeTaskFromProject(oldProjectId, taskId);
      await this.recalculateProjectStats(oldProjectId);
    }
    await this.addTaskToProject(newProjectId, taskId);
    await this.recalculateProjectStats(newProjectId);
  }

  async recalculateProjectStats(projectId: string): Promise<ProjectDocument | null> {
    return this.projectStatsService.recalculateProjectStats(projectId);
  }
}
