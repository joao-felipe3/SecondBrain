import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../shared/user/current-user.decorator';
import { DataResetDto } from './data-reset.dto';
import { DataResetService } from './data-reset.service';

@ApiTags('data-reset')
@Controller('data-reset')
export class DataResetController {
  constructor(private readonly resetter: DataResetService) {}

  @Post()
  @HttpCode(200)
  @ApiOperation({ summary: 'Recomeçar do zero: apaga de vez os grupos escolhidos' })
  reset(@CurrentUser() userId: string, @Body() dto: DataResetDto): Promise<{ removed: number }> {
    return this.resetter.reset(userId, dto.groups);
  }
}
