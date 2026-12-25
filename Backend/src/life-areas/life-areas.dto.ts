import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { MAX_AREA_NAME } from './life-areas.schema';

export class LifeAreaNameDto {
  @ApiProperty({ example: 'Saúde', maxLength: MAX_AREA_NAME })
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty({ message: 'Dê um nome à área.' })
  @MaxLength(MAX_AREA_NAME, { message: `Use até ${MAX_AREA_NAME} letras.` })
  name!: string;
}
