import { Body, Controller, Delete, Get, Param, Post, Put, Query } from '@nestjs/common';
import {
  ApplyFreshStartDto,
  ConvertBrainDumpDto,
  CreateBrainDumpDto,
  DismissFreshStartDto,
  GenerateWoopDto,
  SaveWoopDto,
} from './dto/cognitive.dto';
import { BrainDumpService } from './services/brain-dump.service';
import { FreshStartService } from './services/fresh-start.service';
import { WoopService } from './services/woop.service';

@Controller('cognitive')
export class CognitiveController {
  constructor(
    private readonly brainDump: BrainDumpService,
    private readonly woop: WoopService,
    private readonly freshStart: FreshStartService,
  ) {}

  @Get(':userId/brain-dump')
  listBrainDump(@Param('userId') userId: string, @Query('status') status?: string) {
    return this.brainDump.list(userId, status);
  }

  @Post(':userId/brain-dump')
  createBrainDump(@Param('userId') userId: string, @Body() body: CreateBrainDumpDto) {
    return this.brainDump.create(userId, body);
  }

  @Delete(':userId/brain-dump/:id')
  removeBrainDump(@Param('userId') userId: string, @Param('id') id: string) {
    return this.brainDump.remove(userId, id);
  }

  @Post(':userId/brain-dump/:id/convert')
  convertBrainDump(
    @Param('userId') userId: string,
    @Param('id') id: string,
    @Body() body: ConvertBrainDumpDto,
  ) {
    return this.brainDump.convert(userId, id, body);
  }

  @Get(':userId/woop')
  getWoop(
    @Param('userId') userId: string,
    @Query('projectId') projectId?: string,
    @Query('taskId') taskId?: string,
  ) {
    return this.woop.getPlan(userId, { projectId, taskId });
  }

  @Post(':userId/woop/generate')
  generateWoop(@Param('userId') userId: string, @Body() body: GenerateWoopDto) {
    return this.woop.generatePlan(userId, body);
  }

  @Put(':userId/woop')
  saveWoop(@Param('userId') userId: string, @Body() body: SaveWoopDto) {
    return this.woop.savePlan(userId, body);
  }

  @Post(':userId/woop/:id/create-rule')
  createRuleFromWoop(@Param('userId') userId: string, @Param('id') id: string) {
    return this.woop.materializeIfThenRule(userId, id);
  }

  @Get(':userId/fresh-start/status')
  getFreshStartStatus(
    @Param('userId') userId: string,
    @Query('tzOffsetMinutes') tzOffsetMinutes?: string,
  ) {
    const parsedTz = tzOffsetMinutes !== undefined ? Number(tzOffsetMinutes) : undefined;
    return this.freshStart.getStatus(userId, Number.isFinite(parsedTz) ? parsedTz : undefined);
  }

  @Post(':userId/fresh-start/apply')
  applyFreshStart(@Param('userId') userId: string, @Body() body: ApplyFreshStartDto) {
    return this.freshStart.apply(userId, body);
  }

  @Post(':userId/fresh-start/dismiss')
  dismissFreshStart(@Param('userId') userId: string, @Body() body: DismissFreshStartDto) {
    return this.freshStart.dismiss(userId, body);
  }
}
