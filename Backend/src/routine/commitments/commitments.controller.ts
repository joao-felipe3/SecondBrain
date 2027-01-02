import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../shared/user/current-user.decorator';
import {
  CommitmentIndexDto,
  CommitmentRangeDto,
  CreateCommitmentDto,
  OccurrenceDto,
  UpdateCommitmentDto,
} from './commitment.dto';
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

  @Get('index')
  @ApiOperation({ summary: 'Todos os compromissos, cada um no dia mais próximo (busca)' })
  index(@CurrentUser() userId: string, @Query() { today }: CommitmentIndexDto) {
    return this.commitments.index(userId, today);
  }

  @Post()
  @ApiOperation({ summary: 'Marcar um compromisso com hora' })
  create(@CurrentUser() userId: string, @Body() body: CreateCommitmentDto) {
    return this.commitments.create(userId, body);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Mudar um compromisso; numa série, só um dia ou dele em diante' })
  update(
    @CurrentUser() userId: string,
    @Param('id') id: string,
    @Body() body: UpdateCommitmentDto,
    @Query() which: OccurrenceDto,
  ) {
    return this.commitments.update(userId, id, body, which);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Apagar um compromisso; numa série, só um dia ou dele em diante' })
  remove(@CurrentUser() userId: string, @Param('id') id: string, @Query() which: OccurrenceDto) {
    return this.commitments.remove(userId, id, which);
  }
}
