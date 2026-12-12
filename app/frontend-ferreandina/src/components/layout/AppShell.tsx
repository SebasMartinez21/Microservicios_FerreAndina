import * as Dialog from '@radix-ui/react-dialog'
import {
  Bell,
  Boxes,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Package,
  ShoppingCart,
  Users,
  X,
} from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { ApiError, getApiBase } from '../../api/client'
import { authApi, notificacionesApi } from '../../api/servicios'
import { useAuth } from '../../context/useAuth'
import { Badge, Button, ErrorBanner } from '../ui/Primitives'

interface NavItem {
  to: string
  label: string
  shortLabel: string
  icon: typeof LayoutDashboard
  soloAdmin?: boolean
}

const NAV_ITEMS: NavItem[] = [
  { to: '/dashboard', label: 'Panel e indicadores', shortLabel: 'Panel', icon: LayoutDashboard, soloAdmin: true },
  { to: '/inventario', label: 'Inventario y bodegas', shortLabel: 'Bodega', icon: Boxes },
  { to: '/catalogo', label: 'Catálogo de productos', shortLabel: 'Catálogo', icon: Package },
  { to: '/compras', label: 'Compras y proveedores', shortLabel: 'Compras', icon: ShoppingCart },
  { to: '/alertas', label: 'Alertas y preferencias', shortLabel: 'Alertas', icon: Bell },
  { to: '/usuarios', label: 'Usuarios y roles', shortLabel: 'Usuarios', icon: Users, soloAdmin: true },
]

export function AppShell() {
  const { usuario, esAdmin, cerrarSesion } = useAuth()
  const location = useLocation()
  const [pendientes, setPendientes] = useState<number>(0)
  const [pwdOpen, setPwdOpen] = useState(false)
  const [pwdActual, setPwdActual] = useState('')
  const [pwdNueva, setPwdNueva] = useState('')
  const [pwdError, setPwdError] = useState<string | null>(null)
  const [pwdOk, setPwdOk] = useState(false)
  const [pwdGuardando, setPwdGuardando] = useState(false)

  const itemsVisibles = NAV_ITEMS.filter((item) => !item.soloAdmin || esAdmin)
  const rutaActual = itemsVisibles.find((i) => location.pathname.startsWith(i.to))

  // Polling ligero del contador de alertas pendientes (RF09)
  useEffect(() => {
    let activo = true
    const cargar = async () => {
      try {
        const res = await notificacionesApi.resumen()
        if (activo) setPendientes(res.pendientes)
      } catch {
        // Silencioso: si Notificaciones está caído, las bodegas siguen operando
      }
    }
    void cargar()
    const timer = window.setInterval(cargar, 30000)
    return () => {
      activo = false
      window.clearInterval(timer)
    }
  }, [location.pathname])

  const handleCambiarPassword = async (e: FormEvent) => {
    e.preventDefault()
    setPwdError(null)
    setPwdOk(false)
    setPwdGuardando(true)
    try {
      await authApi.cambiarPassword(pwdActual, pwdNueva)
      setPwdOk(true)
      setPwdActual('')
      setPwdNueva('')
    } catch (err) {
      setPwdError(err instanceof ApiError ? err.message : 'No se pudo cambiar la contraseña')
    } finally {
      setPwdGuardando(false)
    }
  }

  const apiBase = getApiBase()

  return (
    <div className="flex min-h-full bg-[var(--color-bg)]">
      {/* Sidebar escritorio */}
      <aside className="hidden lg:flex lg:w-[var(--sidebar-width)] lg:flex-col lg:fixed lg:inset-y-0 border-r border-[var(--color-border)] bg-[var(--color-surface)]">
        <div className="flex h-[var(--topbar-height)] items-center gap-2.5 border-b border-[var(--color-border)] px-4">
          <img
            src="/logo-isotipo.png"
            alt="FerreAndina"
            className="h-8 w-auto shrink-0 object-contain"
          />
          <div className="min-w-0">
            <p className="font-brand truncate text-base font-bold tracking-tight text-[var(--color-ink)]">
              Ferre<span className="text-blue-600">Andina</span>
            </p>
            <p className="font-mono-tabular text-[10px] uppercase tracking-wider text-[var(--color-ink-subtle)]">
              MZL · PER · ARM
            </p>
          </div>
        </div>

        <nav aria-label="Navegación principal" className="flex-1 space-y-1 overflow-y-auto px-2.5 py-3">
          {itemsVisibles.map((item) => {
            const Icon = item.icon
            return (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `pressable flex items-center justify-between rounded-[var(--radius-md)] px-3 py-2 text-sm font-medium ${
                    isActive
                      ? 'bg-[var(--color-surface-dark)] text-white'
                      : 'text-[var(--color-ink-muted)] hover:bg-[var(--color-surface-muted)] hover:text-[var(--color-ink)]'
                  }`
                }
              >
                <span className="flex items-center gap-2.5 truncate">
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.to === '/alertas' && pendientes > 0 && (
                  <span className="font-mono-tabular rounded-full bg-[var(--color-stock-crit)] px-1.5 py-0.5 text-[10px] font-semibold text-white">
                    {pendientes}
                  </span>
                )}
              </NavLink>
            )
          })}
        </nav>

        <div className="border-t border-[var(--color-border)] p-3">
          <div className="mb-2.5 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-[var(--color-ink)]">{usuario?.nombre}</p>
              <p className="truncate font-mono-tabular text-[11px] text-[var(--color-ink-subtle)]">
                {usuario?.email}
              </p>
            </div>
            <Badge tone={esAdmin ? 'dark' : 'ok'}>{usuario?.rol?.nombre}</Badge>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <Button variant="secondary" size="sm" type="button" onClick={() => setPwdOpen(true)}>
              <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
              Clave
            </Button>
            <Button variant="ghost" size="sm" type="button" onClick={() => void cerrarSesion()}>
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              Salir
            </Button>
          </div>
        </div>
      </aside>

      {/* Contenido principal */}
      <div className="flex flex-1 flex-col lg:pl-[var(--sidebar-width)]">
        <header className="sticky top-0 z-20 flex h-[var(--topbar-height)] items-center justify-between border-b border-[var(--color-border)] bg-[var(--color-surface)]/95 px-4 backdrop-blur-xs lg:px-6">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src="/logo-isotipo.png"
              alt="FerreAndina"
              className="h-6 w-auto shrink-0 object-contain lg:hidden"
            />
            <h1 className="truncate text-base font-semibold tracking-tight text-[var(--color-ink)]">
              {rutaActual?.label || 'FerreAndina S.A.S.'}
            </h1>
          </div>

          <div className="flex items-center gap-2">
            <span
              title={apiBase ? `Gateway directo: ${apiBase}` : 'Gateway vía proxy /api'}
              className="hidden sm:inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-[var(--color-surface-muted)] px-2 py-1 font-mono-tabular text-[11px] text-[var(--color-ink-muted)]"
            >
              <span className="h-1.5 w-1.5 rounded-full bg-[var(--color-stock-ok)]" />
              {apiBase ? apiBase.replace(/^https?:\/\//, '') : 'gateway /api'}
            </span>
            <NavLink
              to="/alertas"
              aria-label={`Alertas pendientes: ${pendientes}`}
              className="pressable relative inline-flex h-9 w-9 items-center justify-center rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-ink-muted)] hover:bg-[var(--color-surface-muted)] hover:text-[var(--color-ink)]"
            >
              <Bell className="h-4 w-4" aria-hidden="true" />
              {pendientes > 0 && (
                <span className="font-mono-tabular absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--color-stock-crit)] px-1 text-[10px] font-bold text-white">
                  {pendientes}
                </span>
              )}
            </NavLink>
            <button
              type="button"
              onClick={() => void cerrarSesion()}
              aria-label="Cerrar sesión"
              className="pressable inline-flex h-9 w-9 items-center justify-center rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-ink-muted)] hover:bg-[var(--color-surface-muted)] lg:hidden"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 pb-[calc(var(--bottom-nav-height)+1.25rem)] lg:p-6 lg:pb-8">
          <Outlet />
        </main>
      </div>

      {/* Navegación inferior móvil (RNF18: operación de bodega en celular/tablet, objetivos >=44px) */}
      <nav
        aria-label="Navegación móvil"
        className="fixed inset-x-0 bottom-0 z-30 flex h-[var(--bottom-nav-height)] items-stretch border-t border-[var(--color-border)] bg-[var(--color-surface)] lg:hidden"
      >
        {itemsVisibles.slice(0, 5).map((item) => {
          const Icon = item.icon
          return (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                `flex flex-1 flex-col items-center justify-center gap-0.5 min-h-[44px] text-[11px] font-medium ${
                  isActive ? 'text-[var(--color-ink)] font-semibold' : 'text-[var(--color-ink-subtle)]'
                }`
              }
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              <span>{item.shortLabel}</span>
            </NavLink>
          )
        })}
      </nav>

      {/* Modal de cambio de contraseña (RF08) */}
      <Dialog.Root open={pwdOpen} onOpenChange={setPwdOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-40 bg-slate-950/40 backdrop-blur-[1px]" />
          <Dialog.Content className="enter-subtle fixed left-1/2 top-1/2 z-50 w-[92vw] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-5 shadow-lg">
            <div className="flex items-center justify-between">
              <Dialog.Title className="text-base font-semibold text-[var(--color-ink)]">
                Cambiar contraseña
              </Dialog.Title>
              <Dialog.Close asChild>
                <button
                  type="button"
                  aria-label="Cerrar"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-[var(--radius-sm)] text-[var(--color-ink-muted)] hover:bg-[var(--color-surface-muted)]"
                >
                  <X className="h-4 w-4" />
                </button>
              </Dialog.Close>
            </div>
            <Dialog.Description className="mt-1 text-xs text-[var(--color-ink-muted)]">
              La nueva contraseña debe tener al menos 8 caracteres.
            </Dialog.Description>

            <form onSubmit={handleCambiarPassword} className="mt-4 space-y-3">
              {pwdError && <ErrorBanner mensaje={pwdError} />}
              {pwdOk && (
                <div className="rounded-[var(--radius-md)] border border-emerald-200 bg-[var(--color-stock-ok-bg)] px-3 py-2 text-xs text-[var(--fa-emerald-700)]">
                  Contraseña actualizada correctamente.
                </div>
              )}
              <div>
                <label htmlFor="pwd-actual" className="block text-xs font-medium text-[var(--color-ink)]">
                  Contraseña actual
                </label>
                <input
                  id="pwd-actual"
                  type="password"
                  required
                  value={pwdActual}
                  onChange={(e) => setPwdActual(e.target.value)}
                  className="mt-1 h-10 w-full rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3 text-sm"
                />
              </div>
              <div>
                <label htmlFor="pwd-nueva" className="block text-xs font-medium text-[var(--color-ink)]">
                  Nueva contraseña
                </label>
                <input
                  id="pwd-nueva"
                  type="password"
                  required
                  minLength={8}
                  value={pwdNueva}
                  onChange={(e) => setPwdNueva(e.target.value)}
                  className="mt-1 h-10 w-full rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Dialog.Close asChild>
                  <Button type="button" variant="secondary">
                    Cancelar
                  </Button>
                </Dialog.Close>
                <Button type="submit" disabled={pwdGuardando}>
                  {pwdGuardando ? 'Guardando...' : 'Actualizar'}
                </Button>
              </div>
            </form>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  )
}
