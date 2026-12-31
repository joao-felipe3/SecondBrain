import { Body, Controller, Delete, Get, Headers, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../shared/user/current-user.decorator';
import { RelationshipVaultService } from './relationship-vault.service';
import {
  CreateRelationshipNoteDto,
  CreateRelationshipThreadDto,
  RegisterBiometricDto,
  SetupVaultDto,
  TouchPersonContactDto,
  UnlockBiometricDto,
  UnlockVaultDto,
  UpdateRelationshipNoteDto,
  UpdateRelationshipThreadDto,
  UpdateVaultSettingsDto,
  UpsertCircleMemberDto,
  UpsertPersonDto,
  UpsertPersonGoalDto,
} from './relationships.dto';
import { RelationshipsService } from './relationships.service';

@ApiTags('relationships')
@Controller('relationships')
export class RelationshipsController {
  constructor(
    private readonly vault: RelationshipVaultService,
    private readonly relationships: RelationshipsService,
  ) {}

  // --------------------------------------------------------------------------- Cofre Trancado (Itens 40, 41 e 45)

  @Get('vault/status')
  @ApiOperation({ summary: 'Consultar estado do Diário Trancado (sem vazar conteúdo)' })
  getVaultStatus(@CurrentUser() userId: string, @Headers('x-vault-token') vaultToken?: string) {
    return this.vault.getStatus(userId, vaultToken);
  }

  @Post('vault/setup')
  @ApiOperation({ summary: 'Criar Diário Trancado com senha/PIN e código de recuperação único' })
  setupVault(@CurrentUser() userId: string, @Body() dto: SetupVaultDto) {
    return this.vault.setupVault(userId, dto);
  }

  @Post('vault/unlock')
  @ApiOperation({ summary: 'Destrancar o Diário com senha/PIN ou código de recuperação' })
  unlockVault(@CurrentUser() userId: string, @Body() dto: UnlockVaultDto) {
    return this.vault.unlockVault(userId, dto);
  }

  @Post('vault/recovery-code')
  @ApiOperation({ summary: 'Gerar outro código de recuperação (o anterior deixa de valer)' })
  renewRecoveryCode(@CurrentUser() userId: string, @Headers('x-vault-token') vaultToken?: string) {
    return this.vault.renewRecoveryCode(userId, vaultToken);
  }

  @Post('vault/lock')
  @ApiOperation({ summary: 'Trancar o Diário imediatamente limpando a chave da memória' })
  lockVault(@CurrentUser() userId: string, @Headers('x-vault-token') vaultToken?: string) {
    return this.vault.lockVault(userId, vaultToken);
  }

  @Patch('vault/settings')
  @ApiOperation({ summary: 'Atualizar auto-bloqueio, modo Pausar, discrição ou senha do Diário' })
  updateVaultSettings(
    @CurrentUser() userId: string,
    @Headers('x-vault-token') vaultToken: string | undefined,
    @Body() dto: UpdateVaultSettingsDto,
  ) {
    return this.vault.updateSettings(userId, vaultToken, dto);
  }

  @Post('vault/biometric/challenge')
  @ApiOperation({ summary: 'Emitir desafio WebAuthn de uso único para biometria' })
  issueBiometricChallenge(@CurrentUser() userId: string) {
    return this.vault.issueBiometricChallenge(userId);
  }

  @Post('vault/biometric/register')
  @ApiOperation({ summary: 'Ativar desbloqueio opcional por biometria (WebAuthn)' })
  registerBiometric(
    @CurrentUser() userId: string,
    @Headers('x-vault-token') vaultToken: string | undefined,
    @Body() dto: RegisterBiometricDto,
  ) {
    return this.vault.registerBiometric(userId, vaultToken, dto);
  }

  @Post('vault/unlock/biometric')
  @ApiOperation({ summary: 'Destrancar o Diário usando credencial biométrica do aparelho' })
  unlockWithBiometric(@CurrentUser() userId: string, @Body() dto: UnlockBiometricDto) {
    return this.vault.unlockWithBiometric(userId, dto);
  }

  @Delete('vault/biometric')
  @ApiOperation({ summary: 'Desativar biometria do Diário Trancado' })
  clearBiometric(@CurrentUser() userId: string, @Headers('x-vault-token') vaultToken?: string) {
    return this.vault.clearBiometric(userId, vaultToken);
  }

  // --------------------------------------------------------------------------- Pessoas e Mapa do Par (Itens 1–6)

  @Get('people')
  @ApiOperation({ summary: 'Listar pessoas no Diário Trancado' })
  listPeople(@CurrentUser() userId: string, @Headers('x-vault-token') vaultToken?: string) {
    return this.relationships.listPeople(userId, vaultToken);
  }

  @Post('people')
  @ApiOperation({ summary: 'Criar página do par ou de pessoa importante' })
  createPerson(
    @CurrentUser() userId: string,
    @Headers('x-vault-token') vaultToken: string | undefined,
    @Body() dto: UpsertPersonDto,
  ) {
    return this.relationships.createPerson(userId, vaultToken, dto);
  }

  @Patch('people/:personId')
  @ApiOperation({ summary: 'Atualizar dados essenciais e perfil da pessoa' })
  updatePerson(
    @CurrentUser() userId: string,
    @Headers('x-vault-token') vaultToken: string | undefined,
    @Param('personId') personId: string,
    @Body() dto: UpsertPersonDto,
  ) {
    return this.relationships.updatePerson(userId, vaultToken, personId, dto);
  }

  @Post('people/:personId/touch')
  @ApiOperation({ summary: 'Registrar contato feito ("Mandei um oi" — Item 35)' })
  recordContactTouch(
    @CurrentUser() userId: string,
    @Headers('x-vault-token') vaultToken: string | undefined,
    @Param('personId') personId: string,
    @Body() dto: TouchPersonContactDto,
  ) {
    return this.relationships.recordContactTouch(userId, vaultToken, personId, dto);
  }

  @Get('thought-of-you')
  @ApiOperation({ summary: 'Sugestões calmas "Pensei em você" sem contador de atraso (Item 35)' })
  listThoughtOfYou(
    @CurrentUser() userId: string,
    @Headers('x-vault-token') vaultToken: string | undefined,
    @Query('referenceDate') referenceDate?: string,
  ) {
    return this.relationships.listThoughtOfYouSuggestions(userId, vaultToken, referenceDate);
  }

  @Post('people/:personId/circle')
  @ApiOperation({ summary: 'Adicionar ou atualizar pessoa do círculo (Quem é quem — Item 5)' })
  upsertCircleMember(
    @CurrentUser() userId: string,
    @Headers('x-vault-token') vaultToken: string | undefined,
    @Param('personId') personId: string,
    @Body() dto: UpsertCircleMemberDto,
  ) {
    return this.relationships.upsertCircleMember(userId, vaultToken, personId, dto);
  }

  @Delete('people/:personId/circle/:memberId')
  @ApiOperation({ summary: 'Remover pessoa do círculo (Quem é quem)' })
  removeCircleMember(
    @CurrentUser() userId: string,
    @Headers('x-vault-token') vaultToken: string | undefined,
    @Param('personId') personId: string,
    @Param('memberId') memberId: string,
  ) {
    return this.relationships.removeCircleMember(userId, vaultToken, personId, memberId);
  }

  @Post('people/:personId/goals')
  @ApiOperation({ summary: 'Adicionar ou atualizar objetivo dela (marco vira fio aberto — Item 6)' })
  upsertGoal(
    @CurrentUser() userId: string,
    @Headers('x-vault-token') vaultToken: string | undefined,
    @Param('personId') personId: string,
    @Body() dto: UpsertPersonGoalDto,
  ) {
    return this.relationships.upsertGoal(userId, vaultToken, personId, dto);
  }

  @Delete('people/:personId/goals/:goalId')
  @ApiOperation({ summary: 'Remover objetivo da lista' })
  removeGoal(
    @CurrentUser() userId: string,
    @Headers('x-vault-token') vaultToken: string | undefined,
    @Param('personId') personId: string,
    @Param('goalId') goalId: string,
  ) {
    return this.relationships.removeGoal(userId, vaultToken, personId, goalId);
  }

  @Get('people/:personId/export')
  @ApiOperation({ summary: 'Exportar todos os dados de uma pessoa (Item 45)' })
  exportPerson(
    @CurrentUser() userId: string,
    @Headers('x-vault-token') vaultToken: string | undefined,
    @Param('personId') personId: string,
  ) {
    return this.relationships.exportPersonData(userId, vaultToken, personId);
  }

  @Delete('people/:personId')
  @ApiOperation({ summary: 'Apagar tudo de uma pessoa de uma vez (Item 45)' })
  deletePerson(
    @CurrentUser() userId: string,
    @Headers('x-vault-token') vaultToken: string | undefined,
    @Param('personId') personId: string,
  ) {
    return this.relationships.deletePersonCompletely(userId, vaultToken, personId);
  }

  // --------------------------------------------------------------------------- Notas e Captura 5s (Itens 1–4, 7–8)

  @Get('notes')
  @ApiOperation({ summary: 'Listar notas cifradas de uma pessoa com busca e filtro' })
  listNotes(
    @CurrentUser() userId: string,
    @Headers('x-vault-token') vaultToken: string | undefined,
    @Query('personId') personId: string,
    @Query('q') q?: string,
    @Query('category') category?: string,
    @Query('inboxOnly') inboxOnly?: string,
  ) {
    return this.relationships.listNotes(userId, vaultToken, personId, {
      q,
      category,
      inboxOnly: inboxOnly === 'true',
    });
  }

  @Post('notes')
  @ApiOperation({ summary: 'Captura rápida em 5s ou nota categorizada (Itens 2, 7, 8 e 33)' })
  createNote(
    @CurrentUser() userId: string,
    @Headers('x-vault-token') vaultToken: string | undefined,
    @Body() dto: CreateRelationshipNoteDto,
  ) {
    return this.relationships.createNote(userId, vaultToken, dto);
  }

  @Patch('notes/:noteId')
  @ApiOperation({ summary: 'Organizar, confirmar palpite ou revisar nota mantendo histórico' })
  updateNote(
    @CurrentUser() userId: string,
    @Headers('x-vault-token') vaultToken: string | undefined,
    @Param('noteId') noteId: string,
    @Body() dto: UpdateRelationshipNoteDto,
  ) {
    return this.relationships.updateNote(userId, vaultToken, noteId, dto);
  }

  @Delete('notes/:noteId')
  @ApiOperation({ summary: 'Remover nota do Diário' })
  removeNote(
    @CurrentUser() userId: string,
    @Headers('x-vault-token') vaultToken: string | undefined,
    @Param('noteId') noteId: string,
  ) {
    return this.relationships.removeNote(userId, vaultToken, noteId);
  }

  // --------------------------------------------------------------------------- Fios Abertos e Boas Notícias (Itens 9–12)

  @Get('threads')
  @ApiOperation({ summary: 'Listar fios abertos, boas notícias e próxima conversa' })
  listThreads(
    @CurrentUser() userId: string,
    @Headers('x-vault-token') vaultToken: string | undefined,
    @Query('personId') personId: string,
    @Query('status') status?: string,
    @Query('kind') kind?: string,
  ) {
    return this.relationships.listThreads(userId, vaultToken, personId, { status, kind });
  }

  @Post('threads')
  @ApiOperation({ summary: 'Criar fio aberto, boa notícia ou item para a próxima conversa' })
  createThread(
    @CurrentUser() userId: string,
    @Headers('x-vault-token') vaultToken: string | undefined,
    @Body() dto: CreateRelationshipThreadDto,
  ) {
    return this.relationships.createThread(userId, vaultToken, dto);
  }

  @Patch('threads/:threadId')
  @ApiOperation({ summary: 'Atualizar fio aberto ou marcar como conversado/arquivado' })
  updateThread(
    @CurrentUser() userId: string,
    @Headers('x-vault-token') vaultToken: string | undefined,
    @Param('threadId') threadId: string,
    @Body() dto: UpdateRelationshipThreadDto,
  ) {
    return this.relationships.updateThread(userId, vaultToken, threadId, dto);
  }

  @Delete('threads/:threadId')
  @ApiOperation({ summary: 'Remover fio aberto' })
  removeThread(
    @CurrentUser() userId: string,
    @Headers('x-vault-token') vaultToken: string | undefined,
    @Param('threadId') threadId: string,
  ) {
    return this.relationships.removeThread(userId, vaultToken, threadId);
  }
}
