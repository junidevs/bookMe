import { Controller, Get, HttpCode, Inject, Post, Query, Req, Res } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { strictLimit } from '../common/throttler.ts';
import type { MeResponse } from '@bookme/contracts';
import { ApiException } from '../common/errors.ts';
import { header, type BookmeRequest, type FastifyReply } from '../common/http.ts';
import { Public } from '../common/public.decorator.ts';
import { AuditService } from '../database/audit.service.ts';
import { OidcService } from './oidc.service.ts';
import { SessionsService } from './sessions.service.ts';
import { UsersService } from './users.service.ts';

@Controller('api/auth')
export class AuthController {
  constructor(
    @Inject(OidcService) private readonly oidc: OidcService,
    @Inject(SessionsService) private readonly sessions: SessionsService,
    @Inject(UsersService) private readonly users: UsersService,
    @Inject(AuditService) private readonly audit: AuditService,
  ) {}

  @Public()
  @Throttle({ default: { limit: strictLimit(), ttl: 60_000 } })
  @Get('login')
  async login(
    @Query('returnTo') returnTo: string | undefined,
    @Res() reply: FastifyReply,
  ): Promise<void> {
    const { url, setCookie } = await this.oidc.start(returnTo ?? '/panel/');
    void reply
      .header('set-cookie', setCookie)
      .header('cache-control', 'no-store')
      .redirect(url, 302);
  }

  @Public()
  @Throttle({ default: { limit: strictLimit(2), ttl: 60_000 } })
  @Get('callback')
  async callback(@Req() request: BookmeRequest, @Res() reply: FastifyReply): Promise<void> {
    const query = request.url.includes('?') ? request.url.slice(request.url.indexOf('?')) : '';
    const cookies = [this.oidc.clearFlowCookie()];
    try {
      const { claims, returnTo } = await this.oidc.finish(header(request, 'cookie'), query);
      const userId = await this.users.signIn(claims, request.id);
      // Whatever session came with the request ends here: sign-in always starts a new one.
      if (request.auth) await this.sessions.revoke(request.auth.sessionHash);
      const session = await this.sessions.create(userId);
      cookies.push(session.setCookie);
      await this.audit.record('login', { userId, requestId: request.id });
      void reply
        .header('set-cookie', cookies)
        .header('cache-control', 'no-store')
        .redirect(returnTo, 302);
    } catch (error) {
      request.log.warn(
        { reason: error instanceof Error ? error.message : 'unknown' },
        'sign-in failed',
      );
      await this.audit.record('login_failed', { requestId: request.id });
      void reply
        .header('set-cookie', cookies)
        .header('cache-control', 'no-store')
        .redirect('/panel/?login=failed', 302);
    }
  }

  @Get('me')
  me(@Req() request: BookmeRequest): MeResponse {
    const auth = request.auth;
    if (!auth) throw new ApiException('unauthorized', 401);
    return {
      user: { name: auth.name ?? '', email: auth.email ?? '' },
      business: auth.business
        ? {
            slug: auth.business.slug,
            name: auth.business.name,
            timeZone: auth.business.timeZone,
            role: auth.business.role,
          }
        : null,
    };
  }

  @Public()
  @Post('logout')
  @HttpCode(200)
  async logout(
    @Req() request: BookmeRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<{ ok: boolean }> {
    if (request.auth) {
      await this.sessions.revoke(request.auth.sessionHash);
      await this.audit.record('logout', { userId: request.auth.userId, requestId: request.id });
    }
    void reply.header('set-cookie', this.sessions.clearCookie());
    return { ok: true };
  }
}
