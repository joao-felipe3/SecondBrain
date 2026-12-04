import { Body, Controller, Delete, Get, Param, Patch, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { TemplatesService } from './templates.service';
import { CreateTemplateDto, RenameTemplateDto } from './dto/template.dto';

@ApiTags('templates')
@Controller('templates')
export class TemplatesController {
  constructor(private readonly templates: TemplatesService) {}

  @Get(':userId')
  @ApiOperation({ summary: 'Listar os modelos de tarefa do usuário' })
  list(@Param('userId') userId: string) {
    return this.templates.list(userId);
  }

  @Post(':userId')
  @ApiOperation({ summary: 'Criar um modelo de tarefa' })
  create(@Param('userId') userId: string, @Body() dto: CreateTemplateDto) {
    return this.templates.create(userId, dto);
  }

  @Patch(':userId/:id')
  @ApiOperation({ summary: 'Renomear um modelo' })
  rename(@Param('userId') userId: string, @Param('id') id: string, @Body() dto: RenameTemplateDto) {
    return this.templates.rename(userId, id, dto.name);
  }

  @Delete(':userId/:id')
  @ApiOperation({ summary: 'Apagar um modelo' })
  remove(@Param('userId') userId: string, @Param('id') id: string) {
    return this.templates.remove(userId, id);
  }
}
