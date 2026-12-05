<?php

use App\Http\Controllers\MetricsController;
use Illuminate\Cookie\Middleware\AddQueuedCookiesToResponse;
use Illuminate\Cookie\Middleware\EncryptCookies;
use Illuminate\Foundation\Http\Middleware\PreventRequestForgery;
use Illuminate\Session\Middleware\StartSession;
use Illuminate\Support\Facades\Route;
use Illuminate\View\Middleware\ShareErrorsFromSession;

// Munkamenet nélkül: a Prometheus kétpercenként sem hozhat létre session-bejegyzést.
Route::get('/metrics', MetricsController::class)->withoutMiddleware([
    EncryptCookies::class,
    AddQueuedCookiesToResponse::class,
    PreventRequestForgery::class,
    StartSession::class,
    ShareErrorsFromSession::class,
]);
