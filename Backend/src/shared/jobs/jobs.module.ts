import { Global, Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { BackgroundJob, BackgroundJobSchema } from './background-job.schema';
import { JobQueue } from './job-queue.service';

/** Fila em segundo plano (Fase 16, ADR-033). Global: qualquer módulo pode deixar um trabalho para depois. */
@Global()
@Module({
  imports: [MongooseModule.forFeature([{ name: BackgroundJob.name, schema: BackgroundJobSchema }])],
  providers: [JobQueue],
  exports: [JobQueue],
})
export class JobsModule {}
