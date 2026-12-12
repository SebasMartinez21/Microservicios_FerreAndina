import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AppShell } from './components/layout/AppShell'
import { AuthProvider } from './context/AuthContext'
import { useAuth } from './context/useAuth'
import { LoginPage } from './pages/LoginPage'
import { ModulePlaceholder } from './pages/ModulePlaceholder'

function RutaProtegida({ soloAdmin = false, children }: { soloAdmin?: boolean; children: React.ReactNode }) {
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
                  <ModulePlaceholder
                    titulo="Dashboard Bento Grid y Mapa 3D de Bodegas"
                    servicio="Reportes + Inventario + Catálogo"
                    endpoints={[
                      'GET /api/reportes/indicadores',
                      'GET /api/reportes/valorizacion',
                      'GET /api/reportes/rotacion',
                      'GET /api/inventario/bodegas/{bodegaId}/stock',
                    ]}
                  />
                </RutaProtegida>
              }
            />
            <Route
              path="/inventario"
              element={
                <ModulePlaceholder
                  titulo="Inventario, Movimientos, Kardex y Reabastecimiento (RF16)"
                  servicio="Inventario"
                  endpoints={[
                    'GET /api/inventario/bodegas',
                    'POST /api/inventario/movimientos',
                    'GET /api/inventario/kardex',
                    'POST /api/inventario/devoluciones',
                    'GET /api/inventario/sugerencias-reabastecimiento',
                  ]}
                />
              }
            />
            <Route
              path="/catalogo"
              element={
                <ModulePlaceholder
                  titulo="Catálogo de Productos y Categorías"
                  servicio="Catálogo"
                  endpoints={[
                    'GET /api/catalogo/productos',
                    'POST /api/catalogo/productos',
                    'GET /api/catalogo/categorias?arbol=true',
                  ]}
                />
              }
            />
            <Route
              path="/compras"
              element={
                <ModulePlaceholder
                  titulo="Proveedores, Órdenes de Compra y Recepciones"
                  servicio="Compras"
                  endpoints={[
                    'GET /api/compras/proveedores',
                    'GET /api/compras/ordenes-compra',
                    'POST /api/compras/ordenes-compra/{ordenId}/recepciones',
                  ]}
                />
              }
            />
            <Route
              path="/alertas"
              element={
                <ModulePlaceholder
                  titulo="Alertas de Stock y Preferencias de Notificación"
                  servicio="Notificaciones"
                  endpoints={[
                    'GET /api/notificaciones/alertas',
                    'POST /api/notificaciones/alertas/{id}/atender',
                    'GET/PUT /api/notificaciones/preferencias',
                  ]}
                />
              }
            />
            <Route
              path="/usuarios"
              element={
                <RutaProtegida soloAdmin>
                  <ModulePlaceholder
                    titulo="Gestión de Usuarios y Roles"
                    servicio="API Gateway"
                    endpoints={['GET /api/usuarios', 'POST /api/usuarios', 'PUT /api/usuarios/{id}/rol']}
                  />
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
