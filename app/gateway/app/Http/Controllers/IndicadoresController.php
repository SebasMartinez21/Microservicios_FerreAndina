<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;

class IndicadoresController extends Controller
{
    public function iniciarSesion(Request $request)
    {
        $datos = $request->validate(['email' => 'required|email', 'password' => 'required|string']);

        if (!Auth::attempt(['correo' => $datos['email'], 'password' => $datos['password'], 'activo' => true])) {
            return back()->withErrors(['email' => 'Correo o contraseña incorrectos'])
                ->withInput($request->only('email'));
        }

        $request->session()->regenerate();

        return redirect()->route('indicadores');
    }

    public function cerrarSesion(Request $request)
    {
        Auth::logout();
        $request->session()->invalidate();
        $request->session()->regenerateToken();

        return redirect()->route('login');
    }

    public function mostrar(Request $request, ProxyController $proxy)
    {
        abort_unless($request->user()->activo, 403);

        $respuesta = $proxy->reenviarReportes($request, 'indicadores');
        if (!$respuesta->isSuccessful()) {
            return $respuesta;
        }

        return response()->view('indicadores', ['indicadores' => json_decode($respuesta->getContent(), true)])
            ->header('Cache-Control', 'no-store');
    }
}
