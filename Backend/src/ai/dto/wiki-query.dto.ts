import { IsNotEmpty, IsNumber, IsOptional, IsString, Max, Min } from 'class-validator';

export class WikiQueryDto {
  @IsString()
  @IsNotEmpty()
  query: string;

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(20)
  topK?: number;
}

export interface WikiSourceDto {
  path: string;
  score: number;
  snippet: string;
}

export interface WikiQueryResponseDto {
  answer: string;
  sources: WikiSourceDto[];
}
