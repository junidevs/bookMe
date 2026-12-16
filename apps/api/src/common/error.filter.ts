import { Catch, HttpException, type ArgumentsHost, type ExceptionFilter } from '@nestjs/common';
import * as Sentry from '@sentry/nestjs';
import type { ErrorResponse } from '@bookme/contracts';
import { ApiException, statusCodes } from './errors.ts';
import type { FastifyReply, FastifyRequest } from './http.ts';
import { scrubError } from './scrub.ts';

/** Turns every error into `{ "error": code }` from the contract. Details stay in the logs. */
@Catch()
export class ErrorFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const reply = http.getResponse<FastifyReply>();
    const request = http.getRequest<FastifyRequest>();
    let status = 500;
    let body: ErrorResponse = { error: 'internal' };

    if (exception instanceof ApiException) {
      status = exception.getStatus();
      body = exception.getResponse() as ErrorResponse;
    } else if (exception instanceof HttpException) {
      status = exception.getStatus();
      body = { error: statusCodes[status] ?? (status < 500 ? 'validation_failed' : 'internal') };
    } else if (isFastifyError(exception)) {
      status = exception.statusCode;
      body = { error: statusCodes[status] ?? 'internal' };
    }

    if (status >= 500) {
      // Without the failing row or query values, which may hold a customer's name and e-mail.
      const safe = scrubError(exception);
      request.log.error({ err: safe }, 'request failed');
      Sentry.captureException(safe);
      body = { error: 'internal' };
    }
    void reply.status(status).header('cache-control', 'no-store').send(body);
  }
}

function isFastifyError(error: unknown): error is { statusCode: number } {
  return (
    typeof error === 'object' &&
    error !== null &&
    'statusCode' in error &&
    typeof (error as { statusCode: unknown }).statusCode === 'number' &&
    (error as { statusCode: number }).statusCode < 500
  );
}
