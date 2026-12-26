import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { InjectConnection } from '@nestjs/mongoose';
import { type Connection, ConnectionStates } from 'mongoose';
import { usesRealDatabase } from '../../config/database';
import { Public } from '../../shared/auth/public.decorator';

/** Para a hospedagem e o aviso de queda. É público, então só diz se funciona e se é o ambiente de teste. */
@Controller('health')
export class HealthController {
  constructor(@InjectConnection() private readonly connection: Connection) {}

  @Public()
  @Get()
  check(): { status: 'ok'; testDatabase?: true } {
    if (this.connection.readyState !== ConnectionStates.connected) {
      throw new ServiceUnavailableException('Sem conexão com o banco.');
    }
    return usesRealDatabase() ? { status: 'ok' } : { status: 'ok', testDatabase: true };
  }
}
