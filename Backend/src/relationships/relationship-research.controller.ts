import { Body, Controller, Headers, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../shared/user/current-user.decorator';
import { ExecuteResearchDto, PreviewResearchDto } from './relationship-research.dto';
import { RelationshipResearchService } from './relationship-research.service';

/**
 * Rotas da Fase 20 — Fatia 6: Pesquisa sob pedido com prévia mínima editável e recusa determinística.
 */
@ApiTags('relationships')
@Controller('relationships/research')
export class RelationshipResearchController {
  constructor(private readonly service: RelationshipResearchService) {}

  @Post('preview')
  @ApiOperation({ summary: 'Gerar prévia mínima editável sem nomes/contatos/saúde/brigas (Item 37)' })
  preview(
    @CurrentUser() userId: string | undefined,
    @Headers('x-vault-token') vaultToken: string | undefined,
    @Body() dto: PreviewResearchDto,
  ) {
    return this.service.previewResearch(userId, vaultToken, dto);
  }

  @Post('execute')
  @ApiOperation({
    summary: 'Executar pesquisa sob pedido após confirmação da prévia (ou fallback local sem IA)',
  })
  execute(
    @CurrentUser() userId: string | undefined,
    @Headers('x-vault-token') vaultToken: string | undefined,
    @Body() dto: ExecuteResearchDto,
  ) {
    return this.service.executeResearch(userId, vaultToken, dto);
  }
}
