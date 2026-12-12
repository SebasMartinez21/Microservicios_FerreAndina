import { createContext, useContext } from 'react'
import type { Usuario } from '../api/types'

export interface AuthState {
  usuario: Usuario | null
  cargando: boolean
  esAdmin: boolean
  iniciarSesion: (email: string, password: string) => Promise<Usuario>
  cerrarSesion: () => Promise<void>
  refrescarPerfil: () => Promise<void>
}

export const AuthContext = createContext<AuthState | null>(null)

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth debe usarse dentro de AuthProvider')
  return ctx
}
