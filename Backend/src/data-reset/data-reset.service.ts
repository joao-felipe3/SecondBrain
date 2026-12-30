import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { InjectConnection } from '@nestjs/mongoose';
import type { Connection } from 'mongoose';
import { DailyBackupService } from '../backup/daily-backup.service';
import { RESET_GROUPS, ResetGroup } from './data-reset.catalog';

@Injectable()
export class DataResetService {
  private readonly logger = new Logger('Recomeçar do zero');

  constructor(
    @InjectConnection() private readonly connection: Connection,
    private readonly backups: DailyBackupService,
  ) {}

  /** Apaga de vez o que é da pessoa nos grupos pedidos. Devolve quantos registros saíram. */
  async reset(userId: string, groups: ResetGroup[]): Promise<{ removed: number }> {
    // o app Android não baixa arquivos: onde há backup configurado, a cópia sai no servidor, antes de apagar
    if ((await this.backups.status()).enabled && !(await this.backups.backupNow())) {
      throw new ServiceUnavailableException('O backup não saiu, então nada foi apagado. Tente de novo.');
    }
    const wanted = new Set<string>(groups.flatMap((group) => RESET_GROUPS[group]));
    const models = Object.values(this.connection.models).filter((model) =>
      wanted.has(model.collection.name),
    );
    let removed = 0;
    for (const model of models) {
      // registro antigo, de antes do campo, não tem dono gravado
      const mine = model.schema.path('userId') ? { userId: { $in: [String(userId), null] } } : {};
      // direto na coleção: os ganchos de apagar guardariam na lixeira o que é para sumir
      const { deletedCount } = await model.collection.deleteMany(mine);
      removed += deletedCount;
    }
    this.logger.log(`Grupos ${groups.join(', ')}: ${removed} registros apagados`);
    return { removed };
  }
}
