import { ArgumentsHost, Catch, ExceptionFilter, HttpStatus } from '@nestjs/common';
import type { Response } from 'express';
import { Error as MongooseError } from 'mongoose';

/**
 * Dado recusado pelo schema do Mongoose é erro de quem pediu (400), não do servidor (500). Acontecia, por exemplo, em
 * `POST /projects` com só os campos que o DTO exige: o schema pede mais e a rota caía em 500 (linha de base da Fase 7).
 *
 * Só trata `ValidationError` (campo obrigatório, enum, mínimo) e `CastError` (id ou tipo inválido); qualquer outro
 * erro segue para o tratamento padrão do Nest.
 */
@Catch(MongooseError.ValidationError, MongooseError.CastError)
export class MongooseValidationFilter implements ExceptionFilter {
  catch(error: MongooseError.ValidationError | MongooseError.CastError, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<Response>();
    const message =
      error instanceof MongooseError.ValidationError
        ? Object.values(error.errors).map((issue) => issue.message)
        : [`Valor inválido para ${error.path}`];

    response.status(HttpStatus.BAD_REQUEST).json({
      statusCode: HttpStatus.BAD_REQUEST,
      error: 'Bad Request',
      message,
    });
  }
}
