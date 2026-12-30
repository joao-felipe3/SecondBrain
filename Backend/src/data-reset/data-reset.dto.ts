import { ApiProperty } from '@nestjs/swagger';
import { ArrayNotEmpty, ArrayUnique, Equals, IsIn } from 'class-validator';
import { RESET_GROUP_NAMES, ResetGroup } from './data-reset.catalog';

export class DataResetDto {
  @ApiProperty({ enum: RESET_GROUP_NAMES, isArray: true })
  @ArrayNotEmpty()
  @ArrayUnique()
  @IsIn(RESET_GROUP_NAMES, { each: true })
  groups!: ResetGroup[];

  @ApiProperty({ example: 'APAGAR' })
  @Equals('APAGAR')
  confirm!: string;
}
