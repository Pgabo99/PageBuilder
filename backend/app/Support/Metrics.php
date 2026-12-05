<?php

namespace App\Support;

use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Queue;

/**
 * Egyszerű Prometheus-metrikák a publikálásról. A számlálók a közös cache-ben (production: Redis) élnek,
 * így a worker és a webkiszolgáló ugyanazt látja; külső kliensfüggőség nincs. Csak kis kardinalitású címkék.
 */
class Metrics
{
    /** A publikálás időtartamának hisztogram-határai (másodperc). */
    public const BUCKETS = [0.1, 0.25, 0.5, 1, 2.5, 5, 10, 30, 60];

    public const STATUSES = ['succeeded', 'failed'];

    private const PREFIX = 'metrics:publish:';

    // A hisztogram csak a sikeres futásokat méri; a sikertelen (végleg elbukott) jobnak nincs értelmes időtartama.
    public function recordFailure(): void
    {
        Cache::increment(self::PREFIX.'total:failed');
    }

    public function recordSuccess(float $seconds): void
    {
        Cache::increment(self::PREFIX.'total:succeeded');

        foreach (self::BUCKETS as $bound) {
            if ($seconds <= $bound) {
                Cache::increment(self::PREFIX.'bucket:'.$bound);
            }
        }

        Cache::increment(self::PREFIX.'count');
        Cache::increment(self::PREFIX.'sum_ms', (int) round($seconds * 1000));
    }

    public function render(): string
    {
        $count = (int) Cache::get(self::PREFIX.'count', 0);
        $lines = [
            '# HELP pagebuilder_publish_total Befejezett publikálási jobok állapot szerint.',
            '# TYPE pagebuilder_publish_total counter',
        ];

        foreach (self::STATUSES as $status) {
            $lines[] = sprintf('pagebuilder_publish_total{status="%s"} %d', $status, (int) Cache::get(self::PREFIX.'total:'.$status, 0));
        }

        $lines[] = '# HELP pagebuilder_publish_duration_seconds A publikálási job futásideje.';
        $lines[] = '# TYPE pagebuilder_publish_duration_seconds histogram';

        foreach (self::BUCKETS as $bound) {
            $lines[] = sprintf('pagebuilder_publish_duration_seconds_bucket{le="%s"} %d', $bound, (int) Cache::get(self::PREFIX.'bucket:'.$bound, 0));
        }

        $lines[] = sprintf('pagebuilder_publish_duration_seconds_bucket{le="+Inf"} %d', $count);
        $lines[] = sprintf('pagebuilder_publish_duration_seconds_sum %.3f', (int) Cache::get(self::PREFIX.'sum_ms', 0) / 1000);
        $lines[] = sprintf('pagebuilder_publish_duration_seconds_count %d', $count);

        $lines[] = '# HELP pagebuilder_queue_length Feldolgozásra váró jobok száma a sorban.';
        $lines[] = '# TYPE pagebuilder_queue_length gauge';
        $lines[] = sprintf('pagebuilder_queue_length %d', Queue::size());

        return implode("\n", $lines)."\n";
    }
}
