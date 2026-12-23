import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { InjectConnection } from '@nestjs/mongoose';
import { type Connection, ConnectionStates } from 'mongoose';
import { Public } from '../../shared/auth/public.decorator';

/** Para a hospedagem e o aviso de queda. É público, então só diz se funciona. */
@Controller('health')
export class HealthController {
  constructor(@InjectConnection() private readonly connection: Connection) {}

  @Public()
  @Get()
  check(): { status: 'ok' } {
    if (this.connection.readyState !== ConnectionStates.connected) {
      throw new ServiceUnavailableException('Sem conexão com o banco.');
    }
    return { status: 'ok' };
  }
}
