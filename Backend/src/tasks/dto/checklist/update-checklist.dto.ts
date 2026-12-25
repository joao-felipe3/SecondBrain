import { IsArray } from 'class-validator';
import { ChecklistItemDto } from '../task/create-task.dto';

export class UpdateChecklistDto {
  // sem decorador o `whitelist` do ValidationPipe descarta o campo e a rota recusa tudo
  @IsArray()
  checklist!: Array<string | ChecklistItemDto>;
}
