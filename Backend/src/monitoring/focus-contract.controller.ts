import { Body, Controller, Delete, Get, Param, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  ConfirmExitDto,
  ContractEventDto,
  CreateFocusContractDto,
  EmergencyDto,
} from './dto/focus-contract.dto';
import { GuardianDevice } from '../shared/auth/guardian-device.decorator';
import { FocusContractService, type FocusContractsView } from './services/focus-contract.service';

/** Contratos de foco do modo Carrasco (Fase 13). As rotas usadas pelo app devolvem o estado novo. */
@ApiTags('monitoring')
@Controller('monitoring/:userId/guardian')
export class FocusContractController {
  constructor(private readonly contracts: FocusContractService) {}

  @Get('contracts')
  @ApiOperation({ summary: 'Contratos de foco abertos e recentes, e o que nunca é bloqueado' })
  list(@Param('userId') userId: string): Promise<FocusContractsView> {
    return this.contracts.overview(userId);
  }

  @Post('contracts')
  @ApiOperation({ summary: 'Fazer ou agendar um contrato de foco, com confirmação explícita' })
  create(
    @Param('userId') userId: string,
    @Body() body: CreateFocusContractDto,
  ): Promise<FocusContractsView> {
    return this.contracts.create(userId, body);
  }

  @Delete('contracts/:id')
  @ApiOperation({ summary: 'Cancelar um contrato que ainda não começou' })
  cancel(@Param('userId') userId: string, @Param('id') id: string): Promise<FocusContractsView> {
    return this.contracts.cancel(userId, id);
  }

  @Post('contracts/:id/exit')
  @ApiOperation({ summary: 'Pedir para sair antes do fim: começa a espera' })
  requestExit(@Param('userId') userId: string, @Param('id') id: string): Promise<FocusContractsView> {
    return this.contracts.requestExit(userId, id);
  }

  @Delete('contracts/:id/exit')
  @ApiOperation({ summary: 'Desistir de sair' })
  withdrawExit(@Param('userId') userId: string, @Param('id') id: string): Promise<FocusContractsView> {
    return this.contracts.withdrawExit(userId, id);
  }

  @Post('contracts/:id/exit/confirm')
  @ApiOperation({ summary: 'Sair, depois da espera e com a frase digitada' })
  confirmExit(
    @Param('userId') userId: string,
    @Param('id') id: string,
    @Body() body: ConfirmExitDto,
  ): Promise<FocusContractsView> {
    return this.contracts.confirmExit(userId, id, body.phrase);
  }

  @Post('contracts/:id/emergency')
  @ApiOperation({ summary: 'Emergência: encerrar o contrato na hora' })
  emergency(
    @Param('userId') userId: string,
    @Param('id') id: string,
    @Body() body: EmergencyDto,
  ): Promise<FocusContractsView> {
    return this.contracts.emergency(userId, id, body?.reason);
  }

  @GuardianDevice()
  @Post('contract-events')
  @ApiOperation({ summary: 'Quebra ou emergência percebida pelo cliente do computador' })
  recordEvent(
    @Param('userId') userId: string,
    @Body() body: ContractEventDto,
  ): Promise<{ recorded: boolean }> {
    return this.contracts.recordEvent(userId, body);
  }
}
