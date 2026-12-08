import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type { SmartObjectiveDto } from '../../dto/smart-objective.dto';
import { ProjectsService } from '../../projects.service';
import { PlanningService } from '../../services/strategy/planning.service';
import type { AgentStep, AgentStepContext } from '../agent.types';
import { describeSavedSmart } from './saved-smart.util';

export const SMART_STEP_ID = 'smart';

/** O SMART salvo vem do banco com datas como Date; o rascunho usa o mesmo formato da API (texto ISO). */
function asDraft(saved: object): SmartObjectiveDto {
  return JSON.parse(JSON.stringify(saved)) as SmartObjectiveDto;
}

/**
 * Etapa 2: o objetivo SMART. Com as respostas confirmadas pelo usuário (`input.answers`) a IA gera o SMART; sem elas, o
 * SMART já salvo no projeto é reaproveitado, sem chamada de IA. O verificador exige o que a WBS precisa: horas por semana
 * e prazo.
 */
@Injectable()
export class SmartStep implements AgentStep {
  readonly id = SMART_STEP_ID;

  constructor(
    private readonly projects: ProjectsService,
    private readonly planning: PlanningService,
  ) {}

  async run(ctx: AgentStepContext): Promise<SmartObjectiveDto> {
    const project = await this.projects.findOne(ctx.projectId);
    if (!project) throw new NotFoundException('Project not found');
    const answers = Array.isArray(ctx.input.answers)
      ? ctx.input.answers.filter((a): a is string => typeof a === 'string' && a.trim() !== '')
      : [];

    if (answers.length === 0) {
      if (project.smartObjective) return asDraft(project.smartObjective);
      throw new BadRequestException(
        'Informe as respostas das perguntas ou salve o objetivo SMART do projeto antes de iniciar o agente.',
      );
    }

    const goals = [
      project.shortTermGoal && `Curto prazo: ${project.shortTermGoal}`,
      project.midTermGoal && `Médio prazo: ${project.midTermGoal}`,
      project.longTermGoal && `Longo prazo: ${project.longTermGoal}`,
    ].filter(Boolean);
    const saved = project.smartObjective
      ? `\nObjetivo SMART já salvo (mantenha o que as respostas não mudarem):\n${describeSavedSmart(project.smartObjective)}`
      : '';
    const projectContext = `Nome: ${project.name}\nDescrição: ${project.description ?? ''}\n${goals.join('\n')}${saved}`;
    return this.planning.generateSmartFrom({ projectContext, answers, feedback: ctx.feedback });
  }

  verify(output: unknown): string[] {
    const smart = output as Partial<SmartObjectiveDto>;
    const problems: string[] = [];
    if (!(Number(smart.weeklyHours) > 0)) {
      problems.push(
        'O objetivo não informa quantas horas por semana o usuário dedica ao projeto; sem isso a WBS não pode ser dimensionada.',
      );
    }
    if (!smart.deadline && !String(smart.temporal ?? '').trim()) {
      problems.push('O objetivo não traz um prazo final.');
    }
    return problems;
  }
}
