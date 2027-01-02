import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { REVIEW_GRADES, type ReviewGrade } from './academy-srs.rules';

export class GenerateFlashcardsDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(4)
  @Max(12)
  count?: number;
}

export class DraftNoteCardsDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  noteId!: string;

  /** A nota ou o trecho escolhido, como está na tela. */
  @IsString()
  @IsNotEmpty()
  @MaxLength(50_000)
  text!: string;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  moduleId?: string | null;
}

export class NoteCardDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(300)
  front!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(800)
  back!: string;

  @IsIn(['ai', 'manual'])
  source!: 'ai' | 'manual';
}

export class SaveNoteCardsDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  noteId!: string;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  moduleId?: string | null;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(30)
  @ValidateNested({ each: true })
  @Type(() => NoteCardDto)
  cards!: NoteCardDto[];
}

export class CreateFlashcardDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(300)
  front!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(800)
  back!: string;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  moduleId?: string | null;
}

export class UpdateFlashcardDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(300)
  front?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(800)
  back?: string;

  @IsOptional()
  @IsBoolean()
  resetProgress?: boolean;
}

export class ReviewFlashcardDto {
  @IsIn(REVIEW_GRADES)
  grade!: ReviewGrade;
}

export class GenerateQuizDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(60)
  moduleId!: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(3)
  @Max(8)
  count?: number;

  @IsOptional()
  @IsBoolean()
  includeCode?: boolean;
}

export class QuizAnswerDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(40)
  questionId!: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(4)
  choiceIndex?: number | null;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  text?: string;
}

export class SubmitQuizDto {
  @IsArray()
  @ArrayMaxSize(8)
  @ValidateNested({ each: true })
  @Type(() => QuizAnswerDto)
  answers!: QuizAnswerDto[];
}
