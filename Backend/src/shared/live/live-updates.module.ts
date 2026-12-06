import { Module, type MiddlewareConsumer, type NestModule } from '@nestjs/common';
import { LiveUpdatesController } from './live-updates.controller';
import { LiveUpdatesService } from './live-updates.service';
import { requestContextMiddleware } from './request-context';

/** Avisos ao vivo (SSE) e o contexto do pedido que diz de qual aba veio cada gravação. */
@Module({
  controllers: [LiveUpdatesController],
  providers: [LiveUpdatesService],
  exports: [LiveUpdatesService],
})
export class LiveUpdatesModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(requestContextMiddleware).forRoutes('{*splat}');
  }
}
