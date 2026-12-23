import { IsDefined, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { RecurringRuleDto } from '../task/create-task.dto';

export class UpdateRecurringRuleDto {
  @IsDefined()
  @ValidateNested()
  @Type(() => RecurringRuleDto)
  recurringRule!: RecurringRuleDto;
}
