import { Global, Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { JobsModule } from '../jobs/jobs.module';
import { DomainEventBus, EventEmitterDomainEventBus } from './domain-event-bus';
import { EventFailure, EventFailureSchema } from './event-failure.schema';
import { EventFailuresService } from './event-failures.service';
import { RedisEventRelay } from './redis-event-relay';

/** Barramento de eventos de domínio, registro de falhas e repasse ao Redis. Global: todo módulo publica. */
@Global()
@Module({
  imports: [
    JobsModule,
    MongooseModule.forFeature([{ name: EventFailure.name, schema: EventFailureSchema }]),
  ],
  providers: [
    RedisEventRelay,
    { provide: DomainEventBus, useClass: EventEmitterDomainEventBus },
    EventFailuresService,
  ],
  exports: [DomainEventBus, EventFailuresService],
})
export class DomainEventsModule {}
