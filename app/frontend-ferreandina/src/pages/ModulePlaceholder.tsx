import { Card, Badge } from '../components/ui/Primitives'

export function ModulePlaceholder({
  titulo,
  servicio,
  endpoints,
}: {
  titulo: string
  servicio: string
  endpoints: string[]
}) {
  return (
    <Card className="enter-subtle p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold text-[var(--color-ink)]">{titulo}</h2>
          <p className="mt-1 text-sm text-[var(--color-ink-muted)]">
            Base lista para el Hito 2. Este módulo consume el servicio{' '}
            <span className="font-mono-tabular font-medium text-[var(--color-ink)]">{servicio}</span>.
          </p>
        </div>
        <Badge tone="warn">Pendiente Hito 2</Badge>
      </div>
      <ul className="mt-4 space-y-1.5 font-mono-tabular text-xs text-[var(--color-ink-muted)]">
        {endpoints.map((ep) => (
          <li key={ep} className="rounded-[var(--radius-sm)] bg-[var(--color-surface-muted)] px-2.5 py-1.5">
            {ep}
          </li>
        ))}
      </ul>
    </Card>
  )
}
