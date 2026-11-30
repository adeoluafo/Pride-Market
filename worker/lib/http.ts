import type { ApiErrorBody } from '../../shared/types.ts'

export type ErrorCode =
  | 'BAD_REQUEST'
  | 'UNAUTHENTICATED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'METHOD_NOT_ALLOWED'
  | 'VALIDATION_FAILED'
  | 'RATE_LIMITED'
  | 'EMAIL_NOT_VERIFIED'
  | 'INTERNAL'
  | 'SERVICE_UNAVAILABLE'

const STATUS: Record<ErrorCode, number> = {
  BAD_REQUEST: 400,
  UNAUTHENTICATED: 401,
  FORBIDDEN: 403,
  EMAIL_NOT_VERIFIED: 403,
  NOT_FOUND: 404,
  METHOD_NOT_ALLOWED: 405,
  VALIDATION_FAILED: 422,
  RATE_LIMITED: 429,
  INTERNAL: 500,
  SERVICE_UNAVAILABLE: 503,
}

/** Thrown by handlers; converted into the standard error body by the router. */
export class ApiError extends Error {
  readonly code: ErrorCode
  readonly field?: string

  constructor(code: ErrorCode, message: string, field?: string) {
    super(message)
    this.code = code
    this.field = field
  }
}

export interface RequestContext {
  request: Request
  env: Env
  ctx: ExecutionContext
  url: URL
  params: Record<string, string>
  requestId: string
}

export function json(data: unknown, init: ResponseInit = {}, requestId?: string): Response {
  const headers = new Headers(init.headers)
  headers.set('content-type', 'application/json; charset=utf-8')
  if (requestId) headers.set('x-request-id', requestId)
  return new Response(JSON.stringify(data), { ...init, headers })
}

export function errorResponse(err: ApiError, requestId: string): Response {
  const body: ApiErrorBody & { error: { field?: string } } = {
    error: { code: err.code, message: err.message, requestId, ...(err.field ? { field: err.field } : {}) },
  }
  return json(body, { status: STATUS[err.code] }, requestId)
}

export async function readJson(request: Request, maxBytes = 8 * 1024): Promise<unknown> {
  const type = request.headers.get('content-type') ?? ''
  if (!type.includes('application/json')) {
    throw new ApiError('BAD_REQUEST', 'Expected application/json body')
  }
  const text = await request.text()
  if (text.length > maxBytes) throw new ApiError('BAD_REQUEST', 'Request body too large')
  try {
    return JSON.parse(text)
  } catch {
    throw new ApiError('BAD_REQUEST', 'Malformed JSON body')
  }
}

export function getCookie(request: Request, name: string): string | null {
  const header = request.headers.get('cookie')
  if (!header) return null
  for (const part of header.split(';')) {
    const [k, ...v] = part.trim().split('=')
    if (k === name) return v.join('=') || null
  }
  return null
}

export function serializeCookie(
  name: string,
  value: string,
  opts: { maxAge: number; secure: boolean },
): string {
  return [
    `${name}=${value}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${opts.maxAge}`,
    ...(opts.secure ? ['Secure'] : []),
  ].join('; ')
}

export function nowIso(): string {
  return new Date().toISOString()
}

export function newId(prefix: string): string {
  return `${prefix}_${crypto.randomUUID().replace(/-/g, '')}`
}
