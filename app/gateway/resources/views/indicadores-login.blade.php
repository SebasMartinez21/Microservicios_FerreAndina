<!DOCTYPE html>
<html lang="es">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Acceso a indicadores | FerreAndina</title>
    <style>
        body { font-family: system-ui, sans-serif; color: #172b29; background: #f2f6f5; }
        main { max-width: 24rem; margin: 8vh auto; padding: 1.5rem; background: white; border-radius: 12px; }
        label, input { display: block; width: 100%; }
        input { box-sizing: border-box; margin: .4rem 0 1rem; padding: .6rem; font: inherit; }
        button { padding: .6rem 1rem; border: 0; border-radius: 6px; background: #135d52; color: white; font: inherit; }
        [role="alert"] { color: #a52620; }
    </style>
</head>
<body>
    <main>
        <h1>Acceso a indicadores</h1>
        @error('email')
            <p role="alert">{{ $message }}</p>
        @enderror
        <form method="post" action="/indicadores/login">
            @csrf
            <label for="email">Correo</label>
            <input id="email" name="email" type="email" value="{{ old('email') }}" autocomplete="username" required>
            <label for="password">Contraseña</label>
            <input id="password" name="password" type="password" autocomplete="current-password" required>
            <button>Iniciar sesión</button>
        </form>
    </main>
</body>
</html>
