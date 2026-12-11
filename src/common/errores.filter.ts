import { ArgumentsHost, Catch, HttpException } from '@nestjs/common';
import { BaseExceptionFilter } from '@nestjs/core';
import * as Sentry from '@sentry/node';

@Catch()
export class ErroresFilter extends BaseExceptionFilter {
  catch(error: unknown, host: ArgumentsHost) {
    const esDelCliente = error instanceof HttpException && error.getStatus() < 500;
    if (!esDelCliente) Sentry.captureException(error);
    super.catch(error, host);
  }
}
