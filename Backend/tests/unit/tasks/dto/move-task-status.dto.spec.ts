import { ValidationPipe } from '@nestjs/common';
import { MoveTaskStatusDto } from '@src/tasks/dto/task/move-task-status.dto';

describe('MoveTaskStatusDto', () => {
  const validationPipe = new ValidationPipe({ transform: true, whitelist: true });
  const metadata = { type: 'body' as const, metatype: MoveTaskStatusDto };

  it('preserves the status when the global whitelist validation runs', async () => {
    const result = await validationPipe.transform(
      { status: 'doing', toIndex: 2, unknown: 'discarded' },
      metadata,
    );

    expect(result).toEqual({ status: 'doing', toIndex: 2 });
  });

  it('rejects status values outside the supported Kanban statuses', async () => {
    await expect(validationPipe.transform({ status: 'in-progress' }, metadata)).rejects.toThrow();
  });
});
