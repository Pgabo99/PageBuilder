<?php

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;

uses(RefreshDatabase::class);

// A helyi `.env` felülírhatja az alapértelmezett nyelvet, ezért a teszt kifejezetten magyarra állít.
beforeEach(function () {
    app()->setLocale('hu');
    $this->withHeader('Origin', 'http://localhost');
});

it('a validációs hibák magyarul, a magyar mezőnevekkel jelennek meg', function () {
    $response = $this->postJson('/api/v1/register', [])->assertUnprocessable();

    expect($response->json('errors.name.0'))->toBe('A(z) név mező megadása kötelező.')
        ->and($response->json('errors.email.0'))->toBe('A(z) e-mail-cím mező megadása kötelező.');
});

it('a foglalt érték és a hossz-korlát magyar üzenetet ad, a hibakulcsok változatlanok', function () {
    User::factory()->create(['email' => 'elek@example.com']);

    $this->postJson('/api/v1/register', [
        'name' => str_repeat('a', 300),
        'email' => 'elek@example.com',
        'password' => 'jelszo-12345',
        'password_confirmation' => 'jelszo-12345',
    ])
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['name', 'email'])
        ->assertJsonPath('errors.email.0', 'A(z) e-mail-cím már foglalt.');
});

it('a hibás belépés magyar üzenetet ad', function () {
    $this->postJson('/api/v1/login', ['email' => 'nincs@example.com', 'password' => 'rossz-jelszo'])
        ->assertUnprocessable()
        ->assertJsonPath('errors.email.0', 'Hibás e-mail-cím vagy jelszó.');
});

// A fordítási fájlok kulcsainak (pontokkal összefűzve) listája.
function translationKeys(array $lines, string $prefix = ''): array
{
    $keys = [];
    foreach ($lines as $key => $value) {
        $keys = [...$keys, ...(is_array($value) ? translationKeys($value, "$prefix$key.") : ["$prefix$key"])];
    }

    return $keys;
}

it('a magyar nyelvfájlok kulcsai megegyeznek a keretrendszer angol fájljaival (frissítéskor új kulcs nem maradhat ki)', function () {
    foreach (['validation', 'auth'] as $file) {
        $english = require base_path("vendor/laravel/framework/src/Illuminate/Translation/lang/en/$file.php");
        $hungarian = require lang_path("hu/$file.php");

        // A `custom` és az `attributes` a projekt saját bővítése (az angol példa-bejegyzések nem számítanak).
        $missing = array_values(array_filter(
            array_diff(translationKeys($english), translationKeys($hungarian)),
            fn (string $key) => ! str_starts_with($key, 'custom.') && ! str_starts_with($key, 'attributes.'),
        ));
        expect($missing)->toBe([], "A hu/$file.php-ból hiányzik: ".implode(', ', $missing));
    }
});
