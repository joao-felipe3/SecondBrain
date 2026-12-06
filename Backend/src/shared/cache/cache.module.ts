import { Global, Module } from '@nestjs/common';
import { CacheService } from './cache.service';
import { ViewCache } from './view-cache.service';

/** Uma instância só do cache para o app inteiro (rascunhos da WBS e leituras das visões). */
@Global()
@Module({
  providers: [CacheService, ViewCache],
  exports: [CacheService, ViewCache],
})
export class CacheModule {}
