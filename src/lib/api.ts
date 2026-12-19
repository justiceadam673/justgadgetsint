import { ZodError, type ZodTypeAny, type z } from 'zod'

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public code?: string,
  ) {
    super(message)
  }
}

export function json(data: unknown, init?: number | ResponseInit) {
  const responseInit = typeof init === 'number' ? { status: init } : init
  return Response.json(data, responseInit)
}

export function errorResponse(error: unknown) {
  if (error instanceof ApiError) {
    return Response.json(
      { error: error.message, ...(error.code ? { code: error.code } : {}) },
      { status: error.status },
    )
  }
  if (error instanceof ZodError) {
    return Response.json(
      {
        error: error.issues[0]?.message || 'Invalid request',
        fields: error.issues.map((issue) => ({
          path: issue.path.join('.'),
          message: issue.message,
        })),
      },
      { status: 400 },
    )
  }
  console.error('Unhandled API error:', error)
  return Response.json({ error: 'Something went wrong' }, { status: 500 })
}

export async function readJson<S extends ZodTypeAny>(
  request: Request,
  schema: S,
): Promise<z.infer<S>> {
  const length = Number(request.headers.get('content-length') || 0)
  if (length > 200_000) throw new ApiError(413, 'Request body is too large')
  let body: unknown
  try {
    body = await request.json()
  } catch {
    throw new ApiError(400, 'Request body must be valid JSON')
  }
  return schema.parse(body)
}

export function clientIp(request: Request) {
  const forwarded = request.headers.get('x-forwarded-for')
  return (
    forwarded?.split(',')[0]?.trim() ||
    request.headers.get('x-real-ip') ||
    'unknown'
  )
}
