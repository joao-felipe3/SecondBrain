import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../shared/user/current-user.decorator';
import { AcademyFlashcardsService } from './academy-flashcards.service';
import { AcademyNotesService } from './academy-notes.service';
import {
  CreateFlashcardDto,
  DraftNoteCardsDto,
  GenerateFlashcardsDto,
  GenerateQuizDto,
  ReviewFlashcardDto,
  SaveNoteCardsDto,
  SubmitQuizDto,
  UpdateFlashcardDto,
} from './academy-practice.dto';
import { AcademyQuizService } from './academy-quiz.service';

@ApiTags('academy')
@Controller('academy')
export class AcademyPracticeController {
  constructor(
    private readonly flashcards: AcademyFlashcardsService,
    private readonly quizzes: AcademyQuizService,
    private readonly notes: AcademyNotesService,
  ) {}

  @Get('review/due-counts')
  @ApiOperation({ summary: 'Contagem de flashcards para revisar por trilha' })
  dueCounts(@CurrentUser() userId: string) {
    return this.flashcards.dueCounts(userId);
  }

  @Get('tracks/:id/flashcards')
  @ApiOperation({ summary: 'Listar flashcards da trilha (opcionalmente filtrados por módulo)' })
  listFlashcards(
    @CurrentUser() userId: string,
    @Param('id') id: string,
    @Query('moduleId') moduleId?: string,
  ) {
    return this.flashcards.listCards(userId, id, moduleId);
  }

  @Post('tracks/:id/flashcards')
  @ApiOperation({ summary: 'Criar flashcard manual na trilha' })
  createFlashcard(
    @CurrentUser() userId: string,
    @Param('id') id: string,
    @Body() dto: CreateFlashcardDto,
  ) {
    return this.flashcards.createCard(userId, id, dto);
  }

  @Post('tracks/:id/note-cards/draft')
  @ApiOperation({ summary: 'Sugerir flashcards a partir de uma nota ou trecho, sem guardar' })
  draftNoteCards(
    @CurrentUser() userId: string,
    @Param('id') id: string,
    @Body() dto: DraftNoteCardsDto,
  ) {
    return this.notes.draft(userId, id, dto);
  }

  @Post('tracks/:id/note-cards')
  @ApiOperation({ summary: 'Guardar os flashcards conferidos, com a nota de origem' })
  saveNoteCards(@CurrentUser() userId: string, @Param('id') id: string, @Body() dto: SaveNoteCardsDto) {
    return this.notes.save(userId, id, dto);
  }

  @Patch('tracks/:id/flashcards/:cardId')
  @ApiOperation({ summary: 'Editar texto ou resetar progresso SRS de um flashcard' })
  updateFlashcard(
    @CurrentUser() userId: string,
    @Param('id') id: string,
    @Param('cardId') cardId: string,
    @Body() dto: UpdateFlashcardDto,
  ) {
    return this.flashcards.updateCard(userId, id, cardId, dto);
  }

  @Delete('tracks/:id/flashcards/:cardId')
  @ApiOperation({ summary: 'Excluir um flashcard da trilha' })
  removeFlashcard(
    @CurrentUser() userId: string,
    @Param('id') id: string,
    @Param('cardId') cardId: string,
  ) {
    return this.flashcards.removeCard(userId, id, cardId);
  }

  @Post('tracks/:id/modules/:moduleId/flashcards/generate')
  @ApiOperation({ summary: 'Gerar flashcards automáticos (IA ou fallback local) para o módulo' })
  generateFlashcards(
    @CurrentUser() userId: string,
    @Param('id') id: string,
    @Param('moduleId') moduleId: string,
    @Body() dto: GenerateFlashcardsDto,
  ) {
    return this.flashcards.generateForModule(userId, id, moduleId, dto.count ?? 8);
  }

  @Get('tracks/:id/review/queue')
  @ApiOperation({ summary: 'Obter fila diária de revisão SRS (SM-2) da trilha' })
  reviewQueue(@CurrentUser() userId: string, @Param('id') id: string, @Query('limit') limit?: string) {
    return this.flashcards.getQueue(userId, id, limit ? Number(limit) : 40);
  }

  @Post('tracks/:id/flashcards/:cardId/review')
  @ApiOperation({ summary: 'Registrar avaliação SM-2 (Errei/Difícil/Bom/Fácil) de um flashcard' })
  reviewFlashcard(
    @CurrentUser() userId: string,
    @Param('id') id: string,
    @Param('cardId') cardId: string,
    @Body() dto: ReviewFlashcardDto,
  ) {
    return this.flashcards.reviewCard(userId, id, cardId, dto.grade);
  }

  @Get('tracks/:id/quizzes')
  @ApiOperation({ summary: 'Listar os últimos quizzes da trilha' })
  listQuizzes(@CurrentUser() userId: string, @Param('id') id: string) {
    return this.quizzes.listQuizzes(userId, id);
  }

  @Post('tracks/:id/quizzes')
  @ApiOperation({ summary: 'Gerar quiz/drill dinâmico para um módulo' })
  generateQuiz(@CurrentUser() userId: string, @Param('id') id: string, @Body() dto: GenerateQuizDto) {
    return this.quizzes.generateQuiz(userId, id, dto);
  }

  @Get('tracks/:id/quizzes/:quizId')
  @ApiOperation({ summary: 'Detalhar um quiz (gabarito omitido enquanto estiver aberto)' })
  getQuiz(@CurrentUser() userId: string, @Param('id') id: string, @Param('quizId') quizId: string) {
    return this.quizzes.getQuiz(userId, id, quizId);
  }

  @Post('tracks/:id/quizzes/:quizId/submit')
  @ApiOperation({ summary: 'Enviar respostas e corrigir quiz (objetivas locais + abertas por IA)' })
  submitQuiz(
    @CurrentUser() userId: string,
    @Param('id') id: string,
    @Param('quizId') quizId: string,
    @Body() dto: SubmitQuizDto,
  ) {
    return this.quizzes.submitQuiz(userId, id, quizId, dto);
  }

  @Delete('tracks/:id/quizzes/:quizId')
  @ApiOperation({ summary: 'Excluir um quiz da trilha' })
  removeQuiz(@CurrentUser() userId: string, @Param('id') id: string, @Param('quizId') quizId: string) {
    return this.quizzes.removeQuiz(userId, id, quizId);
  }
}
