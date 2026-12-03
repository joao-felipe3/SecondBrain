import { IsIn, IsObject, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class CreateTemplateDto {
  @IsString()
  @MinLength(1)
  @MaxLength(60)
  name!: string;

  @IsOptional()
  @IsIn(['task', 'habit', 'project'])
  kind?: 'task' | 'habit' | 'project';

  /** Os campos que o modelo repete; o serviço descarta o que não for conhecido. */
  @IsObject()
  fields!: Record<string, unknown>;
}

export class RenameTemplateDto {
  @IsString()
  @MinLength(1)
  @MaxLength(60)
  name!: string;
}
