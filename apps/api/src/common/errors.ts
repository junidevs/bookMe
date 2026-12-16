import { HttpException } from '@nestjs/common';
import type { ErrorCode, ErrorResponse } from '@bookme/contracts';

/** An error the client may see: an error code from the contract and an HTTP status. */
export class ApiException extends HttpException {
  readonly code: ErrorCode;
  constructor(code: ErrorCode, status: number, issues?: ErrorResponse['issues']) {
    super(issues ? { error: code, issues } : { error: code }, status);
    this.code = code;
  }
}

export const statusCodes: Record<number, ErrorCode> = {
  400: 'validation_failed',
  401: 'unauthorized',
  403: 'forbidden',
  404: 'not_found',
  409: 'slot_taken',
  413: 'payload_too_large',
  415: 'validation_failed',
  422: 'validation_failed',
  429: 'rate_limited',
};
