<?php

use App\Http\Controllers\IndicadoresController;
use Illuminate\Support\Facades\Route;

Route::get('/', fn () => ['mensaje' => 'API Gateway de FerreAndina. Las rutas están en /api']);

Route::view('/indicadores/login', 'indicadores-login')->name('login');
Route::post('/indicadores/login', [IndicadoresController::class, 'iniciarSesion'])->middleware('throttle:10,1');
Route::post('/indicadores/logout', [IndicadoresController::class, 'cerrarSesion'])->middleware('auth');
Route::get('/indicadores', [IndicadoresController::class, 'mostrar'])
    ->middleware(['auth', 'admin'])->name('indicadores');
