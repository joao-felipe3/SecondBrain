import { Controller, Get, Header, StreamableFile } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../shared/user/current-user.decorator';
import { DataExportService } from './data-export.service';

@ApiTags('data-export')
@Controller('data-export')
export class DataExportController {
  constructor(private readonly exporter: DataExportService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Tudo o que é da pessoa, num arquivo JSON; sem senhas, chaves ou sessões' })
  download(@CurrentUser() userId: string): StreamableFile {
    return new StreamableFile(this.exporter.stream(userId), {
      type: 'application/json; charset=utf-8',
      disposition: 'attachment; filename="second-brain.json"',
    });
  }
}
