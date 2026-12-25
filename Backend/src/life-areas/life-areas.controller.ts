import { Body, Controller, Delete, Get, Param, Post, Put } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../shared/user/current-user.decorator';
import { LifeAreaNameDto } from './life-areas.dto';
import { LifeAreasService } from './life-areas.service';

@ApiTags('life-areas')
@Controller('life-areas')
export class LifeAreasController {
  constructor(private readonly areas: LifeAreasService) {}

  @Get()
  @ApiOperation({ summary: 'As áreas da vida, na ordem em que foram criadas' })
  list(@CurrentUser() userId: string) {
    return this.areas.list(userId);
  }

  @Post()
  @ApiOperation({ summary: 'Criar uma área' })
  add(@CurrentUser() userId: string, @Body() { name }: LifeAreaNameDto) {
    return this.areas.add(userId, name);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Renomear uma área' })
  rename(@CurrentUser() userId: string, @Param('id') id: string, @Body() { name }: LifeAreaNameDto) {
    return this.areas.rename(userId, id, name);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Apagar uma área: os projetos e hábitos dela ficam, sem área' })
  remove(@CurrentUser() userId: string, @Param('id') id: string) {
    return this.areas.remove(userId, id);
  }
}
