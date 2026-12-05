<?php

namespace App\Http\Controllers;

use App\Support\Metrics;
use Illuminate\Http\Response;

// Csak a belső (nem publikált) Nginx-porton érhető el, lásd docker/nginx.
class MetricsController extends Controller
{
    public function __invoke(Metrics $metrics): Response
    {
        return response($metrics->render(), 200, ['Content-Type' => 'text/plain; version=0.0.4; charset=utf-8']);
    }
}
