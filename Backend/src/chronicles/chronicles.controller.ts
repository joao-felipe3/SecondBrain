import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { ChroniclesService, type MentorSceneInput, type ProjectEndingInput } from './chronicles.service';

@ApiTags('chronicles')
@Controller('chronicles')
export class ChroniclesController {
  constructor(private readonly chronicles: ChroniclesService) {}

  @Get(':userId/timeline')
  timeline(@Param('userId') userId: string, @Query('limit') limit?: string) {
    return this.chronicles.getTimeline(userId, limit ? Number(limit) : 25);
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

  @Post(':userId/mentor-scene')
  mentorScene(@Param('userId') userId: string, @Body() body: MentorSceneInput) {
    return this.chronicles.recordMentorScene(userId, body);
  }

  @Post(':userId/project-ending')
  projectEnding(@Param('userId') userId: string, @Body() body: ProjectEndingInput) {
    return this.chronicles.recordProjectEnding(userId, body);
  }
}
