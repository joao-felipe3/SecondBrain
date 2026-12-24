import { IsString, MaxLength, MinLength } from 'class-validator';

export class PushTestDto {
  /** O endereço da inscrição deste aparelho, que o navegador informa. */
  @IsString()
  @MinLength(1)
  @MaxLength(2000)
  endpoint!: string;
}
