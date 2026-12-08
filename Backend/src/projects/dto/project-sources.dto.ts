import { ApiProperty } from '@nestjs/swagger';
import { IsString, MaxLength, MinLength } from 'class-validator';

export class AskMaterialsDto {
  @ApiProperty({ description: 'Pergunta sobre os materiais enviados', maxLength: 500 })
  @IsString()
  @MinLength(3)
  @MaxLength(500)
  question!: string;
}
