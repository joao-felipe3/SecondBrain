import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { ProjectWave, ProjectWaveDocument } from '../../schemas/project-wave.schema';
import { ProjectDocument } from '../../schemas/project.schema';

/** Janela máxima pedida de uma vez: um ano e pouco (o calendário pede um mês por vez) */
export const MAX_CALENDAR_RANGE_DAYS = 400;
const DAY_MS = 24 * 60 * 60 * 1000;

export interface CalendarWave {
  projectId: string;
  projectName: string;
  color: string;
  waveNumber: number;
  startDate: string;
  endDate: string;
  status: 'planned' | 'active' | 'completed';
}

/** Ondas de todos os projetos que tocam um período, para o calendário não pedir projeto por projeto. */
@Injectable()
export class CalendarWavesService {
  constructor(
    @InjectModel(ProjectWave.name) private readonly waveModel: Model<ProjectWaveDocument>,
    @InjectModel('Project') private readonly projectModel: Model<ProjectDocument>,
  ) {}

  /** Aceita "2027-01-31" ou uma data completa; qualquer outra coisa é erro do pedido. */
  static parseDate(value: unknown, field: string): Date {
    const text = typeof value === 'string' ? value.trim() : '';
    const date = new Date(text);
    if (!text || Number.isNaN(date.getTime())) {
      throw new BadRequestException(`Data inválida em "${field}": use AAAA-MM-DD.`);
    }
    return date;
  }

  async list(fromValue: unknown, toValue: unknown): Promise<CalendarWave[]> {
    const from = CalendarWavesService.parseDate(fromValue, 'from');
    const to = CalendarWavesService.parseDate(toValue, 'to');
    if (to.getTime() < from.getTime()) {
      throw new BadRequestException('O fim do período vem antes do começo.');
    }
    if ((to.getTime() - from.getTime()) / DAY_MS > MAX_CALENDAR_RANGE_DAYS) {
      throw new BadRequestException(`Período grande demais (máximo ${MAX_CALENDAR_RANGE_DAYS} dias).`);
    }

    // uma onda entra se o intervalo dela cruza o período
    const waves = await this.waveModel
      .find({ startDate: { $lte: to }, endDate: { $gte: from } })
      .sort({ startDate: 1, waveNumber: 1 })
      .lean()
      .exec();
    if (!waves.length) return [];

    const ids = [...new Set(waves.map((wave) => String(wave.projectId)))];
    const projects = await this.projectModel
      .find({ _id: { $in: ids } }, { name: 1, color: 1 })
      .lean()
      .exec();
    const byId = new Map(projects.map((project) => [String(project._id), project]));

    return waves.flatMap((wave) => {
      const project = byId.get(String(wave.projectId));
      // onda de projeto apagado não entra
      if (!project) return [];
      return [
        {
          projectId: String(wave.projectId),
          projectName: project.name,
          color: project.color,
          waveNumber: wave.waveNumber,
          startDate: new Date(wave.startDate).toISOString(),
          endDate: new Date(wave.endDate).toISOString(),
          status: wave.status,
        },
      ];
    });
  }
}
