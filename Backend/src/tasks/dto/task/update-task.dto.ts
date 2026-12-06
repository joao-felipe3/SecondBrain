// o PartialType do swagger valida igual e ainda leva os campos ao OpenAPI (F-02)
import { PartialType } from '@nestjs/swagger';
import { CreateTaskDto } from './create-task.dto';

export class UpdateTaskDto extends PartialType(CreateTaskDto) {}
