import { Body, Controller, Get, HttpCode, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../shared/user/current-user.decorator';
import { DayLayoutQueryDto, SaveDayLayoutDto } from './day-layout.dto';
import { DayLayoutService } from './day-layout.service';

@ApiTags('day-layout')
@Controller('day-layout')
export class DayLayoutController {
  constructor(private readonly layouts: DayLayoutService) {}

  @Get()
  @ApiOperation({ summary: 'Como as missões foram distribuídas nas janelas do dia' })
  get(@CurrentUser() userId: string, @Query() query: DayLayoutQueryDto) {
    return this.layouts.get(userId, query.date);
  }

  @Post()
  @HttpCode(200)
  @ApiOperation({ summary: 'Salvar a distribuição do dia inteira (a última gravação vale)' })
  save(@CurrentUser() userId: string, @Body() body: SaveDayLayoutDto) {
    return this.layouts.save(userId, body);
  }
}
