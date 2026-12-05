<?php

use App\Jobs\PublishWebsite;
use App\Models\Page;
use App\Models\User;
use App\Models\Website;
use App\Services\SitePublisher;
use App\Support\Metrics;
use Illuminate\Filesystem\Filesystem;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Log;

uses(RefreshDatabase::class);

beforeEach(function () {
    Cache::flush();
    $this->dir = sys_get_temp_dir().'/pb-metrics-'.bin2hex(random_bytes(4));
    config(['publishing.path' => $this->dir]);
});

afterEach(fn () => (new Filesystem)->deleteDirectory($this->dir));

it('a sikeres publikálás számlálót, hisztogramot és strukturált naplót ad', function () {
    $website = Website::factory()->for(User::factory()->create())->create(['slug' => 'proba']);
    Page::factory()->for($website)->create(['slug' => 'kezdolap', 'position' => 1, 'content' => []]);
    Log::spy();

    (new PublishWebsite($website->id))->handle(app(SitePublisher::class), app(Metrics::class));

    $body = $this->get('/metrics')->assertOk()->getContent();
    expect($body)
        ->toContain('pagebuilder_publish_total{status="succeeded"} 1')
        ->toContain('pagebuilder_publish_total{status="failed"} 0')
        ->toContain('pagebuilder_publish_duration_seconds_count 1')
        ->toContain('pagebuilder_publish_duration_seconds_bucket{le="+Inf"} 1')
        ->toContain('pagebuilder_queue_length ');
    Log::shouldHaveReceived('info')->withArgs(fn ($message, $context) => $message === 'Website published'
        && $context['website_id'] === $website->id && isset($context['duration_ms']));
});

it('a végleges hiba számlálót növel, és nem naplóz kivételüzenetet', function () {
    Log::spy();

    (new PublishWebsite(1))->failed(new RuntimeException('titkos: jelszó=abc'));

    expect(app(Metrics::class)->render())->toContain('pagebuilder_publish_total{status="failed"} 1');
    Log::shouldHaveReceived('error')->withArgs(fn ($message, $context) => $context === ['website_id' => 1, 'exception_class' => RuntimeException::class]);
});

it('a /metrics nem hoz létre munkamenet-sütit', function () {
    $this->get('/metrics')->assertOk()->assertHeaderMissing('Set-Cookie');
});

it('a kérés-azonosítót a válasz visszaadja, a hamisított értéket nem fogadja el', function () {
    $valid = $this->get('/up', ['X-Request-Id' => 'abcd-1234-efgh'])->headers->get('X-Request-Id');
    $forged = $this->get('/up', ['X-Request-Id' => "x\nlevel:critical"])->headers->get('X-Request-Id');

    expect($valid)->toBe('abcd-1234-efgh')
        ->and($forged)->toMatch('/^[0-9a-f-]{36}$/');
});
