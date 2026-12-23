import { Injectable } from '@nestjs/common';
import { ProjectRepository } from '../../projects/repositories/project.repository';
import { PaceService } from '../../projects/services/strategy/pace.service';
import type { PaceForecast } from '../../projects/services/strategy/utils/pace.util';
import { percentOf } from '../rules/evolution.util';

/** Cada projeto custa algumas consultas: mais que isto não caberia na tela mesmo. */
const MAX_PROJECTS = 12;
const CLOSED: readonly string[] = ['archived', 'completed'];

export interface EvolutionProject {
  id: string;
  name: string;
  /** Parte das horas previstas que já está feita (0 a 100). */
  done: number;
  /** Onde o plano esperava estar hoje. `null`: sem horas por semana ou sem data de início. */
  planned: number | null;
  /** O mesmo cálculo da página "Ritmo & Prazo" do projeto. */
  forecast: PaceForecast;
}

export interface EvolutionProjectsView {
  projects: EvolutionProject[];
  /** Ainda sem horas previstas: não há com o que medir. */
  unmeasured: Array<{ id: string; name: string }>;
}

/** Quanto cada projeto andou, com o plano ao lado. */
@Injectable()
export class EvolutionProjectsService {
  constructor(
    private readonly projects: ProjectRepository,
    private readonly pace: PaceService,
  ) {}

  async view(now: Date = new Date()): Promise<EvolutionProjectsView> {
    const open = (await this.projects.find())
      .filter((project) => project.kind !== 'routine' && !CLOSED.includes(project.status))
      .slice(0, MAX_PROJECTS);
    const paces = await Promise.allSettled(open.map(({ id }) => this.pace.getOverview(id, now)));
    const view: EvolutionProjectsView = { projects: [], unmeasured: [] };
    paces.forEach((result, i) => {
      const { id, name } = open[i];
      if (result.status !== 'fulfilled') return; // um projeto com dado quebrado não esconde os outros
      const { forecast, curve } = result.value;
      const done = percentOf(forecast.doneHours, forecast.totalHours);
      if (done === null) {
        view.unmeasured.push({ id, name });
        return;
      }
      const planned = forecast.weeklyPlanned > 0 ? curve.points.at(-1)?.planned : undefined;
      view.projects.push({
        id,
        name,
        done,
        planned: planned === undefined ? null : percentOf(planned, forecast.totalHours),
        forecast,
      });
    });
    const due = ({ forecast }: EvolutionProject) =>
      forecast.deadline ? Date.parse(forecast.deadline) : Number.MAX_SAFE_INTEGER;
    view.projects.sort((a, b) => due(a) - due(b));
    return view;
  }
}
