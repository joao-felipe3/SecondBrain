import { Controller, Get, Header, MethodNotAllowedException, Post, Req, Res } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { Outside, OutsideKeyRoute } from '../shared/auth/outside-key.decorator';
import type { OutsideAccess } from '../shared/auth/outside-keys.service';
import { McpService } from './mcp.service';

/** O endereço que o Claude usa (MCP por HTTP, ADR-040). Só abre com a chave dele. */
@ApiExcludeController()
@Controller('mcp')
@OutsideKeyRoute('claude')
export class McpController {
  constructor(private readonly mcp: McpService) {}

  /** O cliente pergunta por um canal de avisos. Não há, e o protocolo pede 405 para dizer isso. */
  @Get()
  @Header('Allow', 'POST')
  noStream(): never {
    throw new MethodNotAllowedException();
  }

  @Post()
  async answer(
    @Req() request: Request,
    @Res() response: Response,
    @Outside() access: OutsideAccess,
  ): Promise<void> {
    const { status, headers, body } = await this.mcp.handle(access, {
      method: request.method,
      headers: request.headers,
      body: request.body as unknown,
    });
    response.status(status).set(headers).send(body);
  }
}
