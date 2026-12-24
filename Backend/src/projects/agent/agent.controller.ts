import { Body, Controller, Get, NotFoundException, Param, Post } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { DeepResearchService } from '../../ai/services/core/deep-research.service';
import { ProjectsService } from '../projects.service';
import { AgentApproveService } from './agent-approve.service';
import { AgentRunService } from './agent-run.service';
import type { AgentRunData } from './agent.types';
import {
  AgentRunResponseDto,
  ApproveAgentRunDto,
  DeepResearchStatusDto,
  ResumeAgentRunDto,
  StartAgentRunDto,
} from './agent.dto';

/** Quanto do texto de cada página vai para a tela (a prévia); o texto inteiro fica no servidor. */
const SOURCE_PREVIEW_CHARS = 801;

/** A tela consulta a execução a cada 2 s: as páginas lidas (até 50) não viajam inteiras toda vez. */
export function forScreen(run: AgentRunData): AgentRunData {
  const research = run.draft?.autonomousResearch as { sources?: { text?: string }[] } | undefined;
  if (!research?.sources?.length) return run;
  const sources = research.sources.map((source) =>
    source.text ? { ...source, text: source.text.slice(0, SOURCE_PREVIEW_CHARS) } : source,
  );
  return { ...run, draft: { ...run.draft, autonomousResearch: { ...research, sources } } };
}

/**
 * O agente que conduz a criação do plano: roda a cadeia em segundo plano, guarda o rascunho completo no servidor e só
 * grava no projeto quando o usuário aprova.
 */
@ApiTags('agent')
@Controller('projects/:id/agent/runs')
export class AgentController {
  constructor(
    private readonly projects: ProjectsService,
    private readonly runs: AgentRunService,
    private readonly approvals: AgentApproveService,
    private readonly deepResearch: DeepResearchService,
  ) {}

  private async assertProject(id: string) {
    const project = await this.projects.findOne(id);
    if (!project) throw new NotFoundException('Project not found');
  }

  @Post()
  @ApiOperation({ summary: 'Iniciar o agente: devolve na hora e roda a cadeia em segundo plano' })
  @ApiOkResponse({ type: AgentRunResponseDto })
  async start(@Param('id') id: string, @Body() dto: StartAgentRunDto) {
    await this.assertProject(id);
    return this.runs.start(id, {
      ...(dto.answers ? { answers: dto.answers } : {}),
      useResearch: dto.useResearch === true,
      useAutonomousResearch: dto.useAutonomousResearch === true,
      useDeepResearch: dto.useDeepResearch === true,
      calibrate: dto.calibrate === true,
    });
  }

  @Get('open')
  @ApiOperation({
    summary: 'A execução em aberto do projeto (rodando, parada ou esperando aprovação), ou null',
  })
  @ApiOkResponse({ type: AgentRunResponseDto })
  async open(@Param('id') id: string) {
    await this.assertProject(id);
    const run = await this.runs.current(id);
    return run ? forScreen(run) : null;
  }

  @Get('deep-research')
  @ApiOperation({
    summary: 'Se a Pesquisa Profunda pode rodar agora, quanto reserva e o motivo quando não pode',
  })
  @ApiOkResponse({ type: DeepResearchStatusDto })
  deepResearchStatus() {
    return this.deepResearch.status();
  }

  @Get(':runId')
  @ApiOperation({ summary: 'Estado da execução, progresso por etapa, gasto e rascunho' })
  @ApiOkResponse({ type: AgentRunResponseDto })
  async get(@Param('id') id: string, @Param('runId') runId: string) {
    await this.assertProject(id);
    return forScreen(await this.runs.get(id, runId));
  }

  @Post(':runId/continue')
  @ApiOperation({ summary: 'Continuar uma execução parada, com orçamento novo' })
  @ApiOkResponse({ type: AgentRunResponseDto })
  async resume(@Param('id') id: string, @Param('runId') runId: string, @Body() dto: ResumeAgentRunDto) {
    await this.assertProject(id);
    return forScreen(await this.runs.resume(id, runId, { accept: dto.accept === true }));
  }

  @Post(':runId/approve')
  @ApiOperation({ summary: 'Aprovar o rascunho: grava no projeto só as seções escolhidas' })
  @ApiOkResponse({ type: AgentRunResponseDto })
  async approve(
    @Param('id') id: string,
    @Param('runId') runId: string,
    @Body() dto: ApproveAgentRunDto,
  ) {
    await this.assertProject(id);
    return forScreen(await this.approvals.approve(id, runId, dto));
  }

  @Post(':runId/discard')
  @ApiOperation({ summary: 'Descartar a execução e o rascunho' })
  @ApiOkResponse({ type: AgentRunResponseDto })
  async discard(@Param('id') id: string, @Param('runId') runId: string) {
    await this.assertProject(id);
    return forScreen(await this.runs.discard(id, runId));
  }
}
