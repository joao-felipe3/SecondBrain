import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { ApiOperation, ApiTags, PickType } from '@nestjs/swagger';
import { CreateBrainDumpDto } from '../cognitive/dto/cognitive.dto';
import { BrainDumpService } from '../cognitive/services/brain-dump.service';
import { OutsideKeyRoute } from '../shared/auth/outside-key.decorator';
import { CurrentUser } from '../shared/user/current-user.decorator';

export class CaptureDto extends PickType(CreateBrainDumpDto, ['text', 'clientId', 'capturedAt']) {}

/** O que a chave de captura abre: só esta rota, que põe um item na Descarga e não devolve nada (ADR-040). */
@ApiTags('outside')
@Controller('outside/brain-dump')
@OutsideKeyRoute('capture')
export class CaptureController {
  constructor(private readonly brainDump: BrainDumpService) {}

  @Post()
  @HttpCode(204)
  @ApiOperation({ summary: 'Pôr um pensamento na Descarga, de fora do app' })
  async capture(@CurrentUser() userId: string, @Body() body: CaptureDto): Promise<void> {
    await this.brainDump.create(userId, body);
  }
}
