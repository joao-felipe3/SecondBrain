import { BadRequestException, Body, Controller, Get, Param, Put } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../shared/user/current-user.decorator';
import { SaveNoteDto } from './notes.dto';
import { NotesService } from './notes.service';

const NOTE_ID = /^[\w-]{8,64}$/;

@ApiTags('notes')
@Controller('notes')
export class NotesController {
  constructor(private readonly notes: NotesService) {}

  @Get()
  @ApiOperation({ summary: 'As notas, da mexida por último à mais antiga' })
  list(@CurrentUser() userId: string) {
    return this.notes.list(userId);
  }

  @Get('trash')
  @ApiOperation({ summary: 'As notas apagadas nos últimos 30 dias' })
  trash(@CurrentUser() userId: string) {
    return this.notes.trash(userId);
  }

  @Put(':id')
  @ApiOperation({
    summary: 'Criar, mudar, apagar ou restaurar uma nota',
    description: 'O id vem de quem escreve. Se a nota mudou em outro aparelho, as duas versões ficam.',
  })
  save(@CurrentUser() userId: string, @Param('id') id: string, @Body() body: SaveNoteDto) {
    if (!NOTE_ID.test(id)) throw new BadRequestException('Id de nota inválido.');
    return this.notes.save(userId, id, body);
  }
}
