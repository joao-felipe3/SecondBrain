import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { ProjectProgress, ProjectProgressDocument } from '../../schemas/project-progress.schema';
import type { RecordProgressParamsDto } from '../../dto/evm.dto';

@Injectable()
export class EVMProgressService {
  constructor(
    @InjectModel(ProjectProgress.name)
    private readonly projectProgressModel: Model<ProjectProgressDocument>,
  ) {}

  private assertValidObjectId(value: string, fieldName: string): void {
    if (!Types.ObjectId.isValid(value)) {
      throw new BadRequestException(`${fieldName} invalido`);
    }
  }

  async recordProgress(dto: RecordProgressParamsDto): Promise<ProjectProgress> {
    const { projectId, completedHours, plannedValue, date, source, taskId } = dto;
    this.assertValidObjectId(projectId, 'projectId');
    if (taskId) {
      this.assertValidObjectId(taskId, 'taskId');
    }

    return this.projectProgressModel.create({
      projectId: new Types.ObjectId(projectId),
      date: date ? new Date(date) : new Date(),
      completedHours,
      plannedValue,
      source: source || 'manual',
      taskId: taskId ? new Types.ObjectId(taskId) : undefined,
    });
  }
}
