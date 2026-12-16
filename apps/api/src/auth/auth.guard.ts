import { Inject, Injectable, type CanActivate, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ApiException } from '../common/errors.ts';
import type { BookmeRequest } from '../common/http.ts';
import { IS_PUBLIC } from '../common/public.decorator.ts';

/** Deny by default: every route needs a session unless it is marked `@Public()`. */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(@Inject(Reflector) private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const isPublic = this.reflector.getAllAndOverride<boolean | undefined>(IS_PUBLIC, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;
    const request = context.switchToHttp().getRequest<BookmeRequest>();
    if (!request.auth) throw new ApiException('unauthorized', 401);
    return true;
  }
}
