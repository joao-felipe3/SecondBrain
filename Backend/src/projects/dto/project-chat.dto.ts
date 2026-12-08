import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class ProjectChatDto {
  @ApiProperty({ description: 'Mensagem sobre o projeto', maxLength: 1000 })
  @IsString()
  @MinLength(2)
  @MaxLength(1000)
  question!: string;

  @ApiPropertyOptional({ description: 'Pesquisar na web antes de responder (limite diário menor)' })
  @IsOptional()
  @IsBoolean()
  web?: boolean;
}
