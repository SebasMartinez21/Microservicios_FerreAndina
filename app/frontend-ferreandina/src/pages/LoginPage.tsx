import { ArrowLeft, KeyRound, Lock, Server, Warehouse } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { ApiError, getApiBase, setApiBase } from '../api/client'
import { authApi } from '../api/servicios'
import { Button, ErrorBanner } from '../components/ui/Primitives'
import { useAuth } from '../context/useAuth'

type ModoAuth = 'login' | 'recuperar' | 'restablecer'

export function LoginPage() {
  const { iniciarSesion } = useAuth()
  const navigate = useNavigate()

  const [modo, setModo] = useState<ModoAuth>('login')
  const [email, setEmail] = useState('admin@ferreandina.com')
  const [password, setPassword] = useState('')
  const [tokenRec, setTokenRec] = useState('')
  const [nuevaPassword, setNuevaPassword] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [info, setInfo] = useState<string | null>(null)

  // Selector opcional para alternar entre Proxy /api, localhost:8000 o NodePort K8s
  const [mostrarApiConfig, setMostrarApiConfig] = useState(false)
  const [apiUrl, setApiUrl] = useState(() => getApiBase())

  const guardarApiUrl = () => {
    setApiBase(apiUrl)
    setInfo(apiUrl.trim() ? `Gateway configurado en ${apiUrl.trim()}` : 'Usando proxy relativo /api')
  }

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    setInfo(null)
    setEnviando(true)
    try {
      const user = await iniciarSesion(email, password)
      navigate(user.rol.nombre === 'ADMIN' ? '/dashboard' : '/inventario', { replace: true })
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'No se pudo iniciar sesión')
    } finally {
      setEnviando(false)
    }
  }

  const handleRecuperar = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    setInfo(null)
    setEnviando(true)
    try {
      await authApi.recuperar(email)
      setInfo('Si el correo está registrado, se envió un código de recuperación válido por 1 hora.')
      setModo('restablecer')
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Error al solicitar recuperación')
    } finally {
      setEnviando(false)
    }
  }

  const handleRestablecer = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    setInfo(null)
    setEnviando(true)
    try {
      await authApi.restablecer(tokenRec, nuevaPassword)
      setInfo('Contraseña restablecida. Ya puedes iniciar sesión con tu nueva clave.')
      setPassword('')
      setModo('login')
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'No se pudo restablecer la contraseña')
    } finally {
      setEnviando(false)
    }
  }

  return (
    <div className="grid min-h-full lg:grid-cols-12">
      {/* Panel izquierdo: identidad industrial técnica */}
      <section className="relative hidden lg:col-span-5 lg:flex lg:flex-col lg:justify-between bg-[var(--color-surface-dark)] p-10 text-white">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-[0.07]"
          style={{
            backgroundImage:
              'linear-gradient(to right, #fff 1px, transparent 1px), linear-gradient(to bottom, #fff 1px, transparent 1px)',
            backgroundSize: '36px 36px',
          }}
        />

        <div className="relative flex items-center gap-3.5">
          <img
            src="/logo-isotipo.png"
            alt="Logotipo FerreAndina"
            className="h-11 w-auto shrink-0 object-contain drop-shadow-[0_2px_10px_rgba(37,99,235,0.35)]"
          />
          <div>
            <p className="font-brand text-xl font-bold tracking-tight text-white">
              Ferre<span className="text-blue-400">Andina</span> S.A.S.
            </p>
            <p className="font-mono-tabular text-[11px] uppercase tracking-widest text-slate-400">
              Control de Inventarios
            </p>
          </div>
        </div>

        <div className="relative space-y-6">
          <h2 className="text-3xl font-semibold leading-tight tracking-tight">
            Operación multi-bodega en tiempo real para el Eje Cafetero.
          </h2>
          <p className="text-sm leading-relaxed text-slate-300">
            Saldos sincronizados con bloqueo optimista, trazabilidad por kardex y reabastecimiento inteligente entre sedes.
          </p>

          <div className="grid grid-cols-3 gap-3 border-t border-slate-800 pt-6">
            {[
              { cod: 'MZL-01', ciudad: 'Manizales', rol: 'Principal' },
              { cod: 'PER-01', ciudad: 'Pereira', rol: 'Regional' },
              { cod: 'ARM-01', ciudad: 'Armenia', rol: 'Regional' },
            ].map((sede) => (
              <div key={sede.cod} className="rounded-[var(--radius-md)] border border-slate-800 bg-slate-900/80 p-3">
                <p className="font-mono-tabular text-xs font-semibold text-emerald-400">{sede.cod}</p>
                <p className="mt-0.5 text-sm font-medium text-white">{sede.ciudad}</p>
                <p className="text-[11px] text-slate-400">{sede.rol}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="relative flex items-center justify-between border-t border-slate-800 pt-4 font-mono-tabular text-[11px] text-slate-400">
          <span>6 MICROSERVICIOS · GATEWAY JWT</span>
          <span>UNAL MANIZALES</span>
        </div>
      </section>

      {/* Panel derecho: formulario de acceso */}
      <section className="flex flex-col justify-center px-6 py-10 sm:px-10 lg:col-span-7">
        <div className="enter-subtle mx-auto w-full max-w-md">
          <div className="mb-6 flex items-center gap-3 lg:hidden">
            <img src="/logo-isotipo.png" alt="Logotipo FerreAndina" className="h-9 w-auto shrink-0 object-contain" />
            <div>
              <p className="font-brand text-lg font-bold text-[var(--color-ink)]">
                Ferre<span className="text-blue-600">Andina</span> S.A.S.
              </p>
              <p className="font-mono-tabular text-[10px] uppercase tracking-wider text-[var(--color-ink-subtle)]">
                Sistema de Inventarios
              </p>
            </div>
          </div>

          <div className="rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-6 sm:p-8">
            <div className="mb-6">
              <div className="mb-2 inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] bg-[var(--color-surface-muted)] px-2 py-0.5 font-mono-tabular text-[11px] font-medium text-[var(--color-ink-muted)]">
                <Warehouse className="h-3.5 w-3.5" aria-hidden="true" />
                ACCESO INTERNO
              </div>
              <h1 className="text-xl font-semibold tracking-tight text-[var(--color-ink)]">
                {modo === 'login' && 'Iniciar sesión'}
                {modo === 'recuperar' && 'Recuperar contraseña'}
                {modo === 'restablecer' && 'Definir nueva contraseña'}
              </h1>
              <p className="mt-1 text-sm text-[var(--color-ink-muted)]">
                {modo === 'login' && 'Ingresa con tu cuenta corporativa para operar el inventario.'}
                {modo === 'recuperar' && 'Recibirás un token de un solo uso para restablecer tu clave.'}
                {modo === 'restablecer' && 'Ingresa el token recibido y tu nueva contraseña.'}
              </p>
            </div>

            <div className="space-y-4">
              {error && <ErrorBanner mensaje={error} />}
              {info && (
                <div className="rounded-[var(--radius-md)] border border-emerald-200 bg-[var(--color-stock-ok-bg)] px-3.5 py-2.5 text-sm text-[var(--fa-emerald-700)]">
                  {info}
                </div>
              )}

              {modo === 'login' && (
                <form onSubmit={handleLogin} className="space-y-4">
                  <div>
                    <label htmlFor="email" className="block text-xs font-medium text-[var(--color-ink)]">
                      Correo electrónico
                    </label>
                    <input
                      id="email"
                      type="email"
                      required
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="usuario@ferreandina.com"
                      className="mt-1 h-11 w-full rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3 text-sm"
                    />
                  </div>
                  <div>
                    <div className="flex items-center justify-between">
                      <label htmlFor="password" className="block text-xs font-medium text-[var(--color-ink)]">
                        Contraseña
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setError(null)
                          setInfo(null)
                          setModo('recuperar')
                        }}
                        className="text-xs font-medium text-[var(--color-ink-muted)] hover:text-[var(--color-ink)] hover:underline"
                      >
                        ¿Olvidaste tu contraseña?
                      </button>
                    </div>
                    <input
                      id="password"
                      type="password"
                      required
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="mt-1 h-11 w-full rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3 text-sm"
                    />
                  </div>
                  <Button type="submit" size="lg" className="w-full" disabled={enviando}>
                    <Lock className="h-4 w-4" aria-hidden="true" />
                    {enviando ? 'Verificando credenciales...' : 'Ingresar al sistema'}
                  </Button>

                  <div className="rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface-muted)] p-3">
                    <p className="font-mono-tabular text-[10px] font-semibold uppercase tracking-wider text-[var(--color-ink-subtle)]">
                      Cuentas de prueba locales
                    </p>
                    <div className="mt-1.5 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setEmail('admin@ferreandina.com')
                          setPassword('admin1234')
                        }}
                        className="font-mono-tabular rounded-[var(--radius-sm)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-2 py-1 text-[11px] text-[var(--color-ink)] hover:bg-slate-50"
                      >
                        ADMIN (admin@ferreandina.com)
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEmail('operador@ferreandina.com')
                          setPassword('operador1234')
                        }}
                        className="font-mono-tabular rounded-[var(--radius-sm)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-2 py-1 text-[11px] text-[var(--color-ink)] hover:bg-slate-50"
                      >
                        OPERADOR (operador@ferreandina.com)
                      </button>
                    </div>
                  </div>
                </form>
              )}

              {modo === 'recuperar' && (
                <form onSubmit={handleRecuperar} className="space-y-4">
                  <div>
                    <label htmlFor="rec-email" className="block text-xs font-medium text-[var(--color-ink)]">
                      Correo electrónico registrado
                    </label>
                    <input
                      id="rec-email"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="mt-1 h-11 w-full rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3 text-sm"
                    />
                  </div>
                  <Button type="submit" size="lg" className="w-full" disabled={enviando}>
                    <KeyRound className="h-4 w-4" aria-hidden="true" />
                    {enviando ? 'Enviando solicitud...' : 'Enviar código de recuperación'}
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    className="w-full"
                    onClick={() => {
                      setError(null)
                      setModo('login')
                    }}
                  >
                    <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                    Volver al inicio de sesión
                  </Button>
                </form>
              )}

              {modo === 'restablecer' && (
                <form onSubmit={handleRestablecer} className="space-y-4">
                  <div>
                    <label htmlFor="rec-token" className="block text-xs font-medium text-[var(--color-ink)]">
                      Token de recuperación
                    </label>
                    <input
                      id="rec-token"
                      type="text"
                      required
                      value={tokenRec}
                      onChange={(e) => setTokenRec(e.target.value)}
                      className="font-mono-tabular mt-1 h-11 w-full rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3 text-sm"
                    />
                  </div>
                  <div>
                    <label htmlFor="rec-pass" className="block text-xs font-medium text-[var(--color-ink)]">
                      Nueva contraseña (mín. 8 caracteres)
                    </label>
                    <input
                      id="rec-pass"
                      type="password"
                      required
                      minLength={8}
                      value={nuevaPassword}
                      onChange={(e) => setNuevaPassword(e.target.value)}
                      className="mt-1 h-11 w-full rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3 text-sm"
                    />
                  </div>
                  <Button type="submit" size="lg" className="w-full" disabled={enviando}>
                    Restablecer contraseña
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    className="w-full"
                    onClick={() => {
                      setError(null)
                      setModo('login')
                    }}
                  >
                    <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                    Volver al inicio de sesión
                  </Button>
                </form>
              )}
            </div>
          </div>

          {/* Selector de entorno Gateway (Proxy / Compose / Minikube NodePort) */}
          <div className="mt-4">
            <button
              type="button"
              onClick={() => setMostrarApiConfig((v) => !v)}
              className="inline-flex items-center gap-1.5 font-mono-tabular text-[11px] text-[var(--color-ink-subtle)] hover:text-[var(--color-ink)]"
            >
              <Server className="h-3.5 w-3.5" aria-hidden="true" />
              {mostrarApiConfig ? 'Ocultar configuración de Gateway' : 'Configurar URL del API Gateway'}
            </button>
            {mostrarApiConfig && (
              <div className="mt-2 flex gap-2 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] p-3">
                <input
                  type="url"
                  value={apiUrl}
                  onChange={(e) => setApiUrl(e.target.value)}
                  placeholder="Vacío = proxy /api (o http://127.0.0.1:30080)"
                  className="font-mono-tabular h-9 flex-1 rounded-[var(--radius-sm)] border border-[var(--color-border-strong)] px-2.5 text-xs"
                />
                <Button type="button" variant="secondary" size="sm" onClick={guardarApiUrl}>
                  Aplicar
                </Button>
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  )
}
