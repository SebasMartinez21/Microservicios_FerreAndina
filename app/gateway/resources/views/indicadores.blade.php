<!DOCTYPE html>
<html lang="es">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Indicadores | FerreAndina</title>
    <style>
        body { margin: 0; background: #f2f6f5; color: #172b29; font-family: system-ui, sans-serif; }
        main { max-width: 60rem; margin: auto; padding: 2rem 1rem; }
        header { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 1rem; }
        dl { display: grid; grid-template-columns: repeat(auto-fit, minmax(12rem, 1fr)); gap: 1rem; }
        dl div, table { padding: 1rem; border: 1px solid #d7e3e0; border-radius: 10px; background: white; }
        dt { font-weight: 600; }
        dd { margin: 0; padding-top: .4rem; font-size: 1.6rem; font-weight: 700; }
        table { width: 100%; border-spacing: 0; text-align: left; }
        td, th { padding: .6rem; border-bottom: 1px solid #d7e3e0; }
        button { padding: .6rem 1rem; border: 0; border-radius: 6px; background: #135d52; color: white; font: inherit; }
    </style>
</head>
<body>
    <main>
        <header>
            <h1>Indicadores de inventario</h1>
            <form method="post" action="/indicadores/logout">
                @csrf
                <button>Cerrar sesión</button>
            </form>
        </header>
        <p>Rotación del {{ $indicadores['periodoRotacion']['desde'] }} al {{ $indicadores['periodoRotacion']['hasta'] }}</p>
        <dl>
            <div><dt>Valor total</dt><dd>$ {{ number_format($indicadores['valorTotal'], 2, ',', '.') }}</dd></div>
            <div><dt>Rotación promedio</dt><dd>{{ number_format($indicadores['rotacionPromedio'], 2, ',', '.') }}</dd></div>
            <div><dt>Quiebres de stock</dt><dd>{{ $indicadores['productosEnQuiebre'] }}</dd></div>
        </dl>
        <h2>Inventario por bodega</h2>
        <table>
            <thead><tr><th>Bodega</th><th>Valor</th><th>Quiebres</th></tr></thead>
            <tbody>
                @forelse ($indicadores['porBodega'] as $bodega)
                    <tr>
                        <td>{{ $bodega['bodegaId'] }}</td>
                        <td>$ {{ number_format($bodega['valor'], 2, ',', '.') }}</td>
                        <td>{{ $bodega['productosEnQuiebre'] }}</td>
                    </tr>
                @empty
                    <tr><td colspan="3">No hay existencias registradas.</td></tr>
                @endforelse
            </tbody>
        </table>
    </main>
</body>
</html>
