import { ApiError, errorResponse, type RequestContext } from './http.ts'

type Handler = (c: RequestContext) => Promise<Response> | Response

interface Route {
  method: string
  pattern: RegExp
  keys: string[]
  handler: Handler
}

/** Minimal path router: supports `:param` segments, e.g. /api/v1/listings/:id */
export class Router {
  private routes: Route[] = []

  on(method: string, path: string, handler: Handler): this {
    const keys: string[] = []
    const source = path.replace(/:([a-zA-Z]+)/g, (_, key: string) => {
      keys.push(key)
      return '([^/]+)'
    })
    this.routes.push({ method, pattern: new RegExp(`^${source}/?$`), keys, handler })
    return this
  }

  async handle(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url)
    const requestId = request.headers.get('cf-ray') ?? crypto.randomUUID()
    let pathMatched = false

    try {
      for (const route of this.routes) {
        const match = route.pattern.exec(url.pathname)
        if (!match) continue
        pathMatched = true
        if (route.method !== request.method && !(route.method === 'GET' && request.method === 'HEAD')) continue

        const params: Record<string, string> = {}
        route.keys.forEach((key, i) => {
          params[key] = decodeURIComponent(match[i + 1])
        })
        return await route.handler({ request, env, ctx, url, params, requestId })
      }
      throw pathMatched
        ? new ApiError('METHOD_NOT_ALLOWED', `${request.method} is not supported here`)
        : new ApiError('NOT_FOUND', 'Not found')
    } catch (err) {
      if (err instanceof ApiError) return errorResponse(err, requestId)
      // Structured log without request bodies or personal data.
      console.error(JSON.stringify({ level: 'error', requestId, path: url.pathname, message: String(err) }))
      return errorResponse(new ApiError('INTERNAL', 'Something went wrong'), requestId)
    }
  }
}
