import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { getStoredToken, setStoredToken, setUnauthorizedHandler } from '../api/client'
import { authApi } from '../api/servicios'
import type { Usuario } from '../api/types'
import { AuthContext } from './useAuth'

export function AuthProvider({ children }: { children: ReactNode }) {
  const [usuario, setUsuario] = useState<Usuario | null>(null)
  const [cargando, setCargando] = useState<boolean>(() => Boolean(getStoredToken()))

  const limpiarSesion = useCallback(() => {
    setStoredToken(null)
    setUsuario(null)
  }, [])

  useEffect(() => {
    setUnauthorizedHandler(limpiarSesion)
    return () => setUnauthorizedHandler(null)
  }, [limpiarSesion])

  const refrescarPerfil = useCallback(async () => {
    if (!getStoredToken()) {
      setUsuario(null)
      setCargando(false)
      return
    }
    try {
      const perfil = await authApi.perfil()
      setUsuario(perfil)
    } catch {
      limpiarSesion()
    } finally {
      setCargando(false)
    }
  }, [limpiarSesion])

  useEffect(() => {
    if (!getStoredToken()) return
    let cancelado = false
    authApi
      .perfil()
      .then((perfil) => {
        if (!cancelado) setUsuario(perfil)
      })
      .catch(() => {
        if (!cancelado) limpiarSesion()
      })
      .finally(() => {
        if (!cancelado) setCargando(false)
      })
    return () => {
      cancelado = true
    }
  }, [limpiarSesion])

  const iniciarSesion = useCallback(async (email: string, password: string) => {
    const res = await authApi.login(email, password)
    setStoredToken(res.token)
    setUsuario(res.usuario)
    return res.usuario
  }, [])

  const cerrarSesion = useCallback(async () => {
    try {
      if (getStoredToken()) await authApi.logout()
    } finally {
      limpiarSesion()
    }
  }, [limpiarSesion])

  return (
    <AuthContext.Provider
      value={{
        usuario,
        cargando,
        esAdmin: usuario?.rol?.nombre === 'ADMIN',
        iniciarSesion,
        cerrarSesion,
        refrescarPerfil,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}
