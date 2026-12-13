import * as Dialog from '@radix-ui/react-dialog'
import { KeyRound, Pencil, Plus, Search, Shield, UserCheck, UserX, X } from 'lucide-react'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { ApiError } from '../api/client'
import { usuariosApi } from '../api/servicios'
import type { Rol, Usuario } from '../api/types'
import { Badge, Button, Card, EmptyState, ErrorBanner } from '../components/ui/Primitives'
import { useAuth } from '../context/useAuth'
import { formatFecha } from '../utils/format'

const LIMITE_PAGINA = 10

function extraerMensajeError(err: unknown, fallback: string): string {
  if (err instanceof ApiError) {
    return err.detalles?.length ? `${err.message}: ${err.detalles.join(', ')}` : err.message
  }
  return fallback
}

export function UsuariosPage() {
  const { esAdmin, usuario: usuarioActual } = useAuth()

  const [roles, setRoles] = useState<Rol[]>([])
  const [usuarios, setUsuarios] = useState<Usuario[]>([])
  const [total, setTotal] = useState(0)
  const [pagina, setPagina] = useState(1)

  const [busquedaInput, setBusquedaInput] = useState('')
  const [q, setQ] = useState('')
  const [rolFiltro, setRolFiltro] = useState('')
  const [activoFiltro, setActivoFiltro] = useState<'' | 'true' | 'false'>('true')

  const [cargando, setCargando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const cargarRoles = useCallback(async () => {
    try {
      const lista = await usuariosApi.roles()
      setRoles(lista)
    } catch {
      // Si falla roles, el listado principal informa conectividad
    }
  }, [])

  const cargarUsuarios = useCallback(async () => {
    if (!esAdmin) return
    setCargando(true)
    setError(null)
    try {
      const res = await usuariosApi.listar({
        pagina,
        limite: LIMITE_PAGINA,
        q: q || undefined,
        rolId: rolFiltro ? Number(rolFiltro) : undefined,
        activo: activoFiltro === '' ? undefined : activoFiltro === 'true',
      })
      setUsuarios(res.datos)
      setTotal(res.total)
    } catch (err) {
      setError(extraerMensajeError(err, 'No se pudo cargar el listado de usuarios.'))
    } finally {
      setCargando(false)
    }
  }, [esAdmin, pagina, q, rolFiltro, activoFiltro])

  useEffect(() => {
    if (!esAdmin) return
    let activoEffect = true
    void Promise.resolve().then(() => {
      if (activoEffect) void cargarRoles()
    })
    return () => {
      activoEffect = false
    }
  }, [esAdmin, cargarRoles])

  useEffect(() => {
    let activoEffect = true
    void Promise.resolve().then(() => {
      if (activoEffect) void cargarUsuarios()
    })
    return () => {
      activoEffect = false
    }
  }, [cargarUsuarios])

  // Modal Crear / Editar Usuario
  const [formOpen, setFormOpen] = useState(false)
  const [editando, setEditando] = useState<Usuario | null>(null)
  const [nombre, setNombre] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [rolId, setRolId] = useState('')
  const [activo, setActivo] = useState(true)
  const [guardando, setGuardando] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  const abrirCrear = () => {
    setEditando(null)
    setNombre('')
    setEmail('')
    setPassword('')
    setRolId(roles.find((r) => r.nombre === 'OPERADOR')?.id.toString() ?? roles[0]?.id.toString() ?? '')
    setActivo(true)
    setFormError(null)
    setFormOpen(true)
  }

  const abrirEditar = (u: Usuario) => {
    setEditando(u)
    setNombre(u.nombre)
    setEmail(u.email)
    setPassword('')
    setRolId(String(u.rol.id))
    setActivo(u.activo)
    setFormError(null)
    setFormOpen(true)
  }

  const guardarUsuario = async (e: FormEvent) => {
    e.preventDefault()
    setFormError(null)

    if (!nombre.trim() || !email.trim()) {
      setFormError('El nombre y el correo electrónico son obligatorios.')
      return
    }

    if (!editando) {
      if (password.length < 8) {
        setFormError('La contraseña debe tener al menos 8 caracteres.')
        return
      }
      if (!rolId) {
        setFormError('Selecciona un rol para el usuario.')
        return
      }
    }

    setGuardando(true)
    try {
      if (editando) {
        await usuariosApi.actualizar(editando.id, {
          nombre: nombre.trim(),
          email: email.trim(),
          activo,
        })
      } else {
        await usuariosApi.crear({
          nombre: nombre.trim(),
          email: email.trim(),
          password,
          rolId: Number(rolId),
        })
      }
      setFormOpen(false)
      await cargarUsuarios()
    } catch (err) {
      setFormError(extraerMensajeError(err, 'No se pudo guardar el usuario.'))
    } finally {
      setGuardando(false)
    }
  }

  // Modal Cambiar Rol
  const [rolTarget, setRolTarget] = useState<Usuario | null>(null)
  const [nuevoRolId, setNuevoRolId] = useState('')
  const [cambiandoRol, setCambiandoRol] = useState(false)
  const [rolError, setRolError] = useState<string | null>(null)

  const abrirCambiarRol = (u: Usuario) => {
    setRolTarget(u)
    setNuevoRolId(String(u.rol.id))
    setRolError(null)
  }

  const confirmarCambioRol = async (e: FormEvent) => {
    e.preventDefault()
    if (!rolTarget || !nuevoRolId) return
    setCambiandoRol(true)
    setRolError(null)
    try {
      await usuariosApi.asignarRol(rolTarget.id, Number(nuevoRolId))
      setRolTarget(null)
      await cargarUsuarios()
    } catch (err) {
      setRolError(extraerMensajeError(err, 'No se pudo asignar el rol.'))
    } finally {
      setCambiandoRol(false)
    }
  }

  // Modal Desactivar Usuario
  const [desactivarTarget, setDesactivarTarget] = useState<Usuario | null>(null)
  const [desactivando, setDesactivando] = useState(false)
  const [desactivarError, setDesactivarError] = useState<string | null>(null)

  const confirmarDesactivar = async () => {
    if (!desactivarTarget) return
    setDesactivando(true)
    setDesactivarError(null)
    try {
      await usuariosApi.desactivar(desactivarTarget.id)
      setDesactivarTarget(null)
      await cargarUsuarios()
    } catch (err) {
      setDesactivarError(extraerMensajeError(err, 'No se pudo desactivar el usuario.'))
    } finally {
      setDesactivando(false)
    }
  }

  if (!esAdmin) {
    return (
      <div className="py-8">
        <EmptyState
          titulo="Acceso restringido"
          descripcion="La administración de usuarios y roles está reservada para cuentas con rol ADMIN."
        />
      </div>
    )
  }

  const totalPaginas = Math.max(1, Math.ceil(total / LIMITE_PAGINA))

  return (
    <div className="space-y-5 enter-subtle">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-brand text-xl font-bold tracking-tight text-[var(--color-ink)]">
            Usuarios y Roles
          </h1>
          <p className="text-xs text-[var(--color-ink-muted)]">
            Control de acceso al sistema (RF07): creación, asignación de roles y activación de cuentas.
          </p>
        </div>

        <Button onClick={abrirCrear}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          Nuevo Usuario
        </Button>
      </div>

      <Card className="p-3.5">
        <form
          onSubmit={(e) => {
            e.preventDefault()
            setQ(busquedaInput.trim())
            setPagina(1)
          }}
          className="flex flex-wrap items-end gap-3"
        >
          <div className="min-w-[220px] flex-1 max-w-sm">
            <label className="block text-xs font-medium text-[var(--color-ink-muted)]">
              Buscar
              <div className="relative mt-1">
                <Search
                  className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-[var(--color-ink-subtle)]"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={busquedaInput}
                  onChange={(e) => setBusquedaInput(e.target.value)}
                  placeholder="Nombre o correo..."
                  className="h-9 w-full rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] pl-8 pr-3 text-sm text-[var(--color-ink)]"
                />
              </div>
            </label>
          </div>

          <label className="w-44 text-xs font-medium text-[var(--color-ink-muted)]">
            Rol
            <select
              value={rolFiltro}
              onChange={(e) => {
                setRolFiltro(e.target.value)
                setPagina(1)
              }}
              className="mt-1 h-9 w-full rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-2.5 text-sm text-[var(--color-ink)]"
            >
              <option value="">Todos los roles</option>
              {roles.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.nombre}
                </option>
              ))}
            </select>
          </label>

          <label className="w-40 text-xs font-medium text-[var(--color-ink-muted)]">
            Estado
            <select
              value={activoFiltro}
              onChange={(e) => {
                setActivoFiltro(e.target.value as '' | 'true' | 'false')
                setPagina(1)
              }}
              className="mt-1 h-9 w-full rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-2.5 text-sm text-[var(--color-ink)]"
            >
              <option value="true">Activos</option>
              <option value="false">Desactivados</option>
              <option value="">Todos</option>
            </select>
          </label>

          <Button type="submit" variant="secondary">
            Filtrar
          </Button>
        </form>
      </Card>

      {error && <ErrorBanner mensaje={error} onRetry={() => void cargarUsuarios()} />}

      {!cargando && usuarios.length === 0 ? (
        <EmptyState
          titulo="Sin usuarios"
          descripcion="No hay usuarios que coincidan con los filtros aplicados."
          accion={
            <Button size="sm" onClick={abrirCrear}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Crear usuario
            </Button>
          }
        />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[var(--color-border)] bg-[var(--color-surface-muted)] text-xs uppercase tracking-wider text-[var(--color-ink-muted)]">
                <tr>
                  <th className="px-3.5 py-2.5">ID</th>
                  <th className="px-3.5 py-2.5">Nombre</th>
                  <th className="px-3.5 py-2.5">Correo</th>
                  <th className="px-3.5 py-2.5">Rol</th>
                  <th className="px-3.5 py-2.5">Estado</th>
                  <th className="px-3.5 py-2.5">Creado</th>
                  <th className="px-3.5 py-2.5 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)]">
                {cargando ? (
                  <tr>
                    <td colSpan={7} className="px-3.5 py-8 text-center text-xs text-[var(--color-ink-muted)]">
                      Cargando usuarios...
                    </td>
                  </tr>
                ) : (
                  usuarios.map((u) => {
                    const esMismoUsuario = usuarioActual?.id === u.id
                    return (
                      <tr key={u.id} className="hover:bg-[var(--color-surface-muted)]/60">
                        <td className="px-3.5 py-2.5 font-mono-tabular text-xs text-[var(--color-ink-muted)]">
                          #{u.id}
                        </td>
                        <td className="px-3.5 py-2.5 font-medium text-[var(--color-ink)]">
                          {u.nombre}
                          {esMismoUsuario && (
                            <span className="ml-2 text-[11px] font-normal text-[var(--color-ink-subtle)]">(Tú)</span>
                          )}
                        </td>
                        <td className="px-3.5 py-2.5 text-xs text-[var(--color-ink-muted)]">{u.email}</td>
                        <td className="px-3.5 py-2.5">
                          <Badge tone={u.rol.nombre === 'ADMIN' ? 'dark' : 'neutral'}>
                            <Shield className="h-3 w-3" aria-hidden="true" />
                            {u.rol.nombre}
                          </Badge>
                        </td>
                        <td className="px-3.5 py-2.5">
                          <Badge tone={u.activo ? 'ok' : 'crit'}>
                            {u.activo ? (
                              <>
                                <UserCheck className="h-3 w-3" aria-hidden="true" />
                                Activo
                              </>
                            ) : (
                              <>
                                <UserX className="h-3 w-3" aria-hidden="true" />
                                Inactivo
                              </>
                            )}
                          </Badge>
                        </td>
                        <td className="px-3.5 py-2.5 text-xs text-[var(--color-ink-muted)]">
                          {formatFecha(u.creadoEn)}
                        </td>
                        <td className="px-3.5 py-2.5 text-right">
                          <div className="inline-flex items-center gap-1">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => abrirEditar(u)}
                              title="Editar o reactivar"
                            >
                              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => abrirCambiarRol(u)}
                              title="Cambiar rol"
                            >
                              <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                            </Button>
                            {u.activo && (
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => {
                                  setDesactivarError(null)
                                  setDesactivarTarget(u)
                                }}
                                title="Desactivar usuario"
                              >
                                <UserX className="h-3.5 w-3.5 text-[var(--color-stock-crit)]" aria-hidden="true" />
                              </Button>
                            )}
                          </div>
                        </td>
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between border-t border-[var(--color-border)] px-3.5 py-2.5 text-xs text-[var(--color-ink-muted)]">
            <span>
              Página <span className="font-mono-tabular font-medium">{pagina}</span> de{' '}
              <span className="font-mono-tabular font-medium">{totalPaginas}</span> ({total} usuarios)
            </span>
            <div className="flex gap-1.5">
              <Button
                variant="secondary"
                size="sm"
                disabled={pagina <= 1}
                onClick={() => setPagina((p) => Math.max(1, p - 1))}
              >
                Anterior
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={pagina >= totalPaginas}
                onClick={() => setPagina((p) => p + 1)}
              >
                Siguiente
              </Button>
            </div>
          </div>
        </Card>
      )}

      {/* MODAL CREAR / EDITAR USUARIO */}
      <Dialog.Root open={formOpen} onOpenChange={setFormOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-40 bg-slate-950/50 backdrop-blur-[1px]" />
          <Dialog.Content className="fixed left-1/2 top-1/2 z-50 w-[95vw] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-5 shadow-xl">
            <div className="flex items-center justify-between border-b border-[var(--color-border)] pb-3">
              <Dialog.Title className="font-brand text-base font-bold text-[var(--color-ink)]">
                {editando ? 'Editar Usuario' : 'Nuevo Usuario'}
              </Dialog.Title>
              <Dialog.Close asChild>
                <button
                  type="button"
                  aria-label="Cerrar"
                  className="rounded-[var(--radius-sm)] p-1 text-[var(--color-ink-muted)] hover:bg-[var(--color-surface-muted)]"
                >
                  <X className="h-4 w-4" />
                </button>
              </Dialog.Close>
            </div>

            <form onSubmit={(e) => void guardarUsuario(e)} className="mt-4 space-y-3">
              {formError && <ErrorBanner mensaje={formError} />}

              <label className="block text-xs font-medium text-[var(--color-ink-muted)]">
                Nombre completo *
                <input
                  type="text"
                  required
                  value={nombre}
                  onChange={(e) => setNombre(e.target.value)}
                  className="mt-1 h-9 w-full rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-2.5 text-sm text-[var(--color-ink)]"
                />
              </label>

              <label className="block text-xs font-medium text-[var(--color-ink-muted)]">
                Correo electrónico *
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="mt-1 h-9 w-full rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-2.5 text-sm text-[var(--color-ink)]"
                />
              </label>

              {!editando && (
                <>
                  <label className="block text-xs font-medium text-[var(--color-ink-muted)]">
                    Contraseña (mínimo 8 caracteres) *
                    <input
                      type="password"
                      required
                      minLength={8}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="mt-1 h-9 w-full rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-2.5 text-sm text-[var(--color-ink)]"
                    />
                  </label>

                  <label className="block text-xs font-medium text-[var(--color-ink-muted)]">
                    Rol *
                    <select
                      required
                      value={rolId}
                      onChange={(e) => setRolId(e.target.value)}
                      className="mt-1 h-9 w-full rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-2.5 text-sm text-[var(--color-ink)]"
                    >
                      <option value="">Seleccionar rol...</option>
                      {roles.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.nombre}
                        </option>
                      ))}
                    </select>
                  </label>
                </>
              )}

              {editando && (
                <label className="flex items-center gap-2 pt-1 text-xs font-medium text-[var(--color-ink)]">
                  <input
                    type="checkbox"
                    checked={activo}
                    onChange={(e) => setActivo(e.target.checked)}
                    className="h-4 w-4 rounded border-[var(--color-border-strong)]"
                  />
                  Cuenta activa
                </label>
              )}

              <div className="flex justify-end gap-2 border-t border-[var(--color-border)] pt-3">
                <Button type="button" variant="secondary" onClick={() => setFormOpen(false)}>
                  Cancelar
                </Button>
                <Button type="submit" disabled={guardando}>
                  {guardando ? 'Guardando...' : editando ? 'Guardar cambios' : 'Crear usuario'}
                </Button>
              </div>
            </form>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      {/* MODAL CAMBIAR ROL */}
      <Dialog.Root open={rolTarget !== null} onOpenChange={(open) => !open && setRolTarget(null)}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-40 bg-slate-950/50 backdrop-blur-[1px]" />
          <Dialog.Content className="fixed left-1/2 top-1/2 z-50 w-[95vw] max-w-sm -translate-x-1/2 -translate-y-1/2 rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-5 shadow-xl">
            <div className="flex items-center justify-between border-b border-[var(--color-border)] pb-3">
              <Dialog.Title className="font-brand text-base font-bold text-[var(--color-ink)]">
                Asignar Rol
              </Dialog.Title>
              <Dialog.Close asChild>
                <button
                  type="button"
                  aria-label="Cerrar"
                  className="rounded-[var(--radius-sm)] p-1 text-[var(--color-ink-muted)] hover:bg-[var(--color-surface-muted)]"
                >
                  <X className="h-4 w-4" />
                </button>
              </Dialog.Close>
            </div>

            <form onSubmit={(e) => void confirmarCambioRol(e)} className="mt-4 space-y-3">
              <p className="text-xs text-[var(--color-ink-muted)]">
                Usuario: <strong className="text-[var(--color-ink)]">{rolTarget?.nombre}</strong>
              </p>

              {rolError && <ErrorBanner mensaje={rolError} />}

              <label className="block text-xs font-medium text-[var(--color-ink-muted)]">
                Nuevo rol
                <select
                  required
                  value={nuevoRolId}
                  onChange={(e) => setNuevoRolId(e.target.value)}
                  className="mt-1 h-9 w-full rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-2.5 text-sm text-[var(--color-ink)]"
                >
                  {roles.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.nombre}
                    </option>
                  ))}
                </select>
              </label>

              <div className="flex justify-end gap-2 border-t border-[var(--color-border)] pt-3">
                <Button type="button" variant="secondary" onClick={() => setRolTarget(null)}>
                  Cancelar
                </Button>
                <Button type="submit" disabled={cambiandoRol}>
                  {cambiandoRol ? 'Guardando...' : 'Actualizar rol'}
                </Button>
              </div>
            </form>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      {/* MODAL DESACTIVAR USUARIO */}
      <Dialog.Root open={desactivarTarget !== null} onOpenChange={(open) => !open && setDesactivarTarget(null)}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-40 bg-slate-950/50 backdrop-blur-[1px]" />
          <Dialog.Content className="fixed left-1/2 top-1/2 z-50 w-[95vw] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-5 shadow-xl">
            <Dialog.Title className="font-brand text-base font-bold text-[var(--color-ink)]">
              Desactivar usuario
            </Dialog.Title>
            <p className="mt-2 text-sm text-[var(--color-ink-muted)]">
              ¿Confirmas desactivar la cuenta de <strong>{desactivarTarget?.nombre}</strong> ({desactivarTarget?.email})?
              No podrá iniciar sesión hasta ser reactivada.
            </p>
            {desactivarError && (
              <div className="mt-3">
                <ErrorBanner mensaje={desactivarError} />
              </div>
            )}
            <div className="mt-4 flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setDesactivarTarget(null)}>
                Cancelar
              </Button>
              <Button variant="danger" disabled={desactivando} onClick={() => void confirmarDesactivar()}>
                {desactivando ? 'Desactivando...' : 'Desactivar'}
              </Button>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  )
}
