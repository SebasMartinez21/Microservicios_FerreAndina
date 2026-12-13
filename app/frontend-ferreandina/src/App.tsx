import { Suspense, lazy } from 'react'
import type { ReactNode } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AppShell } from './components/layout/AppShell'
import { AuthProvider } from './context/AuthContext'
import { useAuth } from './context/useAuth'
import { AlertasPage } from './pages/AlertasPage'
import { CatalogoPage } from './pages/CatalogoPage'
import { ComprasPage } from './pages/ComprasPage'
import { InventarioPage } from './pages/InventarioPage'
import { LoginPage } from './pages/LoginPage'
import { UsuariosPage } from './pages/UsuariosPage'

const DashboardPage = lazy(() =>
  import('./pages/DashboardPage').then((mod) => ({ default: mod.DashboardPage })),
)

function CargandoModulo() {
  return (
    <div className="flex min-h-[240px] items-center justify-center rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-8">
      <p className="font-mono-tabular text-xs uppercase tracking-wider text-[var(--color-ink-subtle)]">
        Cargando panel analítico y mapa 3D...
      </p>
    </div>
  )
}

function RutaProtegida({ soloAdmin = false, children }: { soloAdmin?: boolean; children: ReactNode }) {
  const { usuario, cargando, esAdmin } = useAuth()

  if (cargando) {
    return (
      <div className="flex min-h-full items-center justify-center bg-[var(--color-bg)]">
        <p className="font-mono-tabular text-xs uppercase tracking-wider text-[var(--color-ink-subtle)]">
          Validando sesión...
        </p>
      </div>
    )
  }

  if (!usuario) return <Navigate to="/login" replace />
  if (soloAdmin && !esAdmin) return <Navigate to="/inventario" replace />
  return <>{children}</>
}

function RedireccionInicial() {
  const { usuario, cargando, esAdmin } = useAuth()
  if (cargando) return null
  if (!usuario) return <Navigate to="/login" replace />
  return <Navigate to={esAdmin ? '/dashboard' : '/inventario'} replace />
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route
            element={
              <RutaProtegida>
                <AppShell />
              </RutaProtegida>
            }
          >
            <Route
              path="/dashboard"
              element={
                <RutaProtegida soloAdmin>
                  <Suspense fallback={<CargandoModulo />}>
                    <DashboardPage />
                  </Suspense>
                </RutaProtegida>
              }
            />
            <Route path="/inventario" element={<InventarioPage />} />
            <Route path="/catalogo" element={<CatalogoPage />} />
            <Route path="/compras" element={<ComprasPage />} />
            <Route path="/alertas" element={<AlertasPage />} />
            <Route
              path="/usuarios"
              element={
                <RutaProtegida soloAdmin>
                  <UsuariosPage />
                </RutaProtegida>
              }
            />
          </Route>
          <Route path="*" element={<RedireccionInicial />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  )
}
