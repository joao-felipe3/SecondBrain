// o PartialType do swagger valida igual e ainda leva os campos ao OpenAPI (F-02)
import { PartialType } from '@nestjs/swagger';
import { CreateProjectDto } from './create-project.dto';
import { SmartObjectiveDto } from './smart-objective.dto';

export class UpdateProjectDto extends PartialType(CreateProjectDto) {
  smartObjective?: SmartObjectiveDto;
}
