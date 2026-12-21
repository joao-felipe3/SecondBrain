import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsIn, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';

export class TaskAiDraftDto {
  @ApiProperty({
    description: 'Título da tarefa para gerar todos os demais campos',
    example: 'Lavar louça e tirar cocô dos cachorros',
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(300)
  title!: string;

  @ApiPropertyOptional({
    description: 'Nome do projeto selecionado no formulário',
    example: 'Cotidiano',
  })
  @IsOptional()
  @IsString()
  @MaxLength(150)
  project?: string;

  @ApiPropertyOptional({
    description: 'Descrição já digitada (opcional)',
  })
  @IsOptional()
  @IsString()
  @MaxLength(1500)
  existingDescription?: string;

  @ApiPropertyOptional({
    description: 'Dica extra opcional para guiar a geração',
  })
  @IsOptional()
  @IsString()
  @MaxLength(400)
  hint?: string;
}

export class TaskAiChecklistDto {
  @ApiPropertyOptional({
    description: 'Contexto extra opcional para guiar a geração do checklist',
    example: 'Focar em validação antes de entregar',
  })
  @IsOptional()
  @IsString()
  @MaxLength(400)
  hint?: string;

  @ApiPropertyOptional({
    description: 'Se true, salva automaticamente os itens gerados no checklist da tarefa',
    default: false,
  })
  @IsOptional()
  @IsBoolean()
  apply?: boolean;

  @ApiPropertyOptional({
    description: 'Substitui o checklist atual ou acrescenta apenas itens novos',
    enum: ['replace', 'append'],
    default: 'append',
  })
  @IsOptional()
  @IsIn(['replace', 'append'])
  mode?: 'replace' | 'append';
}

export class TaskAiEnrichDto {
  @ApiPropertyOptional({
    description: 'Dica opcional para refinar descrição, critério de sucesso e passos',
    example: 'Entrega rápida ainda hoje',
  })
  @IsOptional()
  @IsString()
  @MaxLength(400)
  hint?: string;

  @ApiPropertyOptional({
    description: 'Se true, aplica descrição, critério de sucesso e definição de pronto na tarefa',
    default: false,
  })
  @IsOptional()
  @IsBoolean()
  apply?: boolean;
}
