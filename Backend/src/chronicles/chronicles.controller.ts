import {
  BadRequestException,
  Body,
  Controller,
  Get,
  NotFoundException,
  Param,
  Post,
  Query,
  Res,
  StreamableFile,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { ChroniclesService, type ProjectEndingInput } from './chronicles.service';
import { MentorService, type MentorSceneInput } from './mentor.service';
import { TimelineService } from './timeline.service';
import { asTimelineFilter } from './timeline.util';

@ApiTags('chronicles')
@Controller('chronicles')
export class ChroniclesController {
  constructor(
    private readonly chronicles: ChroniclesService,
    private readonly mentor: MentorService,
    private readonly timelines: TimelineService,
  ) {}

  /** a linha do tempo, em dias inteiros; `before` continua de onde a página anterior parou */
  @Get(':userId/timeline')
  timeline(
    @Param('userId') userId: string,
    @Query('kind') kind?: string,
    @Query('before') before?: string,
  ) {
    const until = before ? new Date(String(before)) : null;
    if (until && Number.isNaN(until.getTime())) {
      throw new BadRequestException('Data inválida para continuar a linha do tempo.');
    }
    return this.timelines.page(userId, asTimelineFilter(kind), until);
  }

  @Get(':userId')
  list(
    @Param('userId') userId: string,
    @Query('limit') limit?: string,
    @Query('kind') kind?: string,
    @Query('projectId') projectId?: string,
  ) {
    return this.chronicles.listEntries(userId, limit ? Number(limit) : 30, { kind, projectId });
  }

  @Post(':userId/bard/generate')
  generateBard(@Param('userId') userId: string) {
    return this.chronicles.generateBardWeekly(userId);
  }

  /** o MP3 do canto (30 s); não muda depois de gravado, então o navegador guarda */
  @Get(':userId/bard/:entryId/song')
  async bardSong(
    @Param('userId') userId: string,
    @Param('entryId') entryId: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    const song = await this.chronicles.getBardSong(userId, entryId);
    if (!song) throw new NotFoundException('O Bardo ainda não cantou esta crônica.');
    res.set('Cache-Control', 'private, max-age=31536000, immutable');
    return new StreamableFile(song.audio, { type: song.mime, length: song.audio.length });
  }

  /** a folha do Mestre: os números da semana, o ajuste anterior e a conversa desta semana */
  @Get(':userId/mentor')
  mentorWeek(@Param('userId') userId: string) {
    return this.mentor.getWeek(userId);
  }

  @Post(':userId/mentor-scene')
  mentorScene(@Param('userId') userId: string, @Body() body: MentorSceneInput) {
    return this.mentor.recordScene(userId, body);
  }

  /** seguir o conselho: só aqui as Configurações mudam */
  @Post(':userId/mentor-scene/:entryId/accept')
  acceptCounsel(@Param('userId') userId: string, @Param('entryId') entryId: string) {
    return this.mentor.acceptCounsel(userId, entryId);
  }

  @Post(':userId/project-ending')
  projectEnding(@Param('userId') userId: string, @Body() body: ProjectEndingInput) {
    return this.chronicles.recordProjectEnding(userId, body);
  }
}
