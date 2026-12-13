import type { ErrorApi } from './types'

const TOKEN_KEY = 'ferreandina_jwt'
const API_BASE_KEY = 'ferreandina_api_base'

export class ApiError extends Error {
  status: number
  codigo: string
  detalles?: string[]

  constructor(status: number, body: ErrorApi) {
    super(body.mensaje)
    this.name = 'ApiError'
    this.status = status
    this.codigo = body.codigo
    this.detalles = body.detalles
  }
}

type UnauthorizedHandler = () => void
let onUnauthorized: UnauthorizedHandler | null = null

export function setUnauthorizedHandler(fn: UnauthorizedHandler | null) {
  onUnauthorized = fn
}

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_KEY)
}

export function setStoredToken(token: string | null) {
  if (token) localStorage.setItem(TOKEN_KEY, token)
  else localStorage.removeItem(TOKEN_KEY)
}

/**
 * Permite cambiar el origen del Gateway sin recompilar (vacío = mismo origen vía proxy Vite/Nginx).
 */
export function getApiBase(): string {
  const custom = localStorage.getItem(API_BASE_KEY)?.trim()
  if (custom) return custom.replace(/\/+$/, '')
  return (import.meta.env.VITE_API_BASE || '').replace(/\/+$/, '')
}

export function setApiBase(url: string) {
  const clean = url.trim().replace(/\/+$/, '')
  if (clean) localStorage.setItem(API_BASE_KEY, clean)
  else localStorage.removeItem(API_BASE_KEY)
}

export function buildQuery(params?: Record<string, string | number | boolean | undefined | null>): string {
  if (!params) return ''
  const sp = new URLSearchParams()
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== '') sp.set(k, String(v))
  }
  const q = sp.toString()
  return q ? `?${q}` : ''
}

interface FetchOptions extends Omit<RequestInit, 'body'> {
  body?: unknown
  skipAuth?: boolean
}

export async function apiFetch<T>(path: string, options: FetchOptions = {}): Promise<T> {
  const { body, skipAuth, headers: customHeaders, ...rest } = options
  const headers = new Headers(customHeaders)
  headers.set('Accept', 'application/json')

  if (body !== undefined) {
    headers.set('Content-Type', 'application/json')
  }
  if (!skipAuth) {
    const token = getStoredToken()
    if (token) headers.set('Authorization', `Bearer ${token}`)
  }

  let res: Response
  try {
    res = await fetch(`${getApiBase()}/api${path}`, {
      ...rest,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    })
  } catch {
    throw new ApiError(0, {
      codigo: 'RED_NO_DISPONIBLE',
      mensaje: 'No se pudo conectar con el API Gateway. Verifica que el servicio esté activo.',
    })
  }

  if (res.status === 204 || res.status === 202) {
    return undefined as T
  }

  const data = await res.json().catch(() => null)

  if (!res.ok) {
    if (res.status === 401 && !skipAuth && onUnauthorized) {
      onUnauthorized()
    }
    const errBody: ErrorApi =
      data && typeof data === 'object' && 'mensaje' in data
        ? (data as ErrorApi)
        : { codigo: `HTTP_${res.status}`, mensaje: `Error inesperado (${res.status})` }
    throw new ApiError(res.status, errBody)
  }

  return data as T
}
