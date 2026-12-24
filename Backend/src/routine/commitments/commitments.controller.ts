import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../shared/user/current-user.decorator';
import { CommitmentRangeDto, CreateCommitmentDto, UpdateCommitmentDto } from './commitment.dto';
import { CommitmentsService } from './commitments.service';

@ApiTags('commitments')
@Controller('commitments')
export class CommitmentsController {
  constructor(private readonly commitments: CommitmentsService) {}

  @Get()
  @ApiOperation({ summary: 'Compromissos com hora de um período, os dois dias incluídos' })
  list(@CurrentUser() userId: string, @Query() query: CommitmentRangeDto) {
    return this.commitments.list(userId, query.from, query.to);
  }

  @Post()
  @ApiOperation({ summary: 'Marcar um compromisso com hora' })
  create(@CurrentUser() userId: string, @Body() body: CreateCommitmentDto) {
    return this.commitments.create(userId, body);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Mudar o nome, o dia ou o horário de um compromisso' })
  update(@CurrentUser() userId: string, @Param('id') id: string, @Body() body: UpdateCommitmentDto) {
    return this.commitments.update(userId, id, body);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Apagar um compromisso' })
  remove(@CurrentUser() userId: string, @Param('id') id: string) {
    return this.commitments.remove(userId, id);
  }
}
