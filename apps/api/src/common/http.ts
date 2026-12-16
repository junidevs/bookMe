import type { NestFastifyApplication } from '@nestjs/platform-fastify';

export type FastifyInstance = ReturnType<
  ReturnType<NestFastifyApplication['getHttpAdapter']>['getInstance']
>;

interface Log {
  info(obj: object, msg?: string): void;
  warn(obj: object, msg?: string): void;
  error(obj: object, msg?: string): void;
}

/** The parts of Fastify's request that the API uses (`fastify` itself is not a dependency). */
export interface FastifyRequest {
  id: string;
  ip: string;
  url: string;
  method: string;
  headers: Record<string, string | string[] | undefined>;
  log: Log;
}

export interface FastifyReply {
  header(name: string, value: string | number | readonly string[]): FastifyReply;
  status(code: number): FastifyReply;
  send(payload?: unknown): FastifyReply;
  redirect(url: string, code?: number): FastifyReply;
}

/** Who is signed in, resolved from the session cookie before guards run. */
export interface AuthContext {
  sessionHash: Buffer;
  userId: string;
  email: string | null;
  name: string | null;
  /** The one salon of the account: as its owner, or as staff invited by the owner. */
  business: {
    id: string;
    slug: string;
    name: string;
    timeZone: string;
    role: 'owner' | 'staff';
  } | null;
}

export type BookmeRequest = FastifyRequest & {
  auth?: AuthContext;
  /** RATE_LIMIT_STRICT_PER_MINUTE, set on every request for the throttler. */
  strictLimit?: number;
};

export function header(
  request: { headers: Record<string, unknown> },
  name: string,
): string | undefined {
  const value = request.headers[name.toLowerCase()];
  return typeof value === 'string' ? value : Array.isArray(value) ? String(value[0]) : undefined;
}
