<?php

declare(strict_types=1);

/**
 * Casino Slot API Integration — PHP 8.2+ reference client.
 * Seamless wallet: launch session + signed webhook verification.
 *
 * NOTE: base URL and secret key are placeholders (env-driven).
 */
final class SlotApiClient
{
    public function __construct(
        private readonly string $baseUrl,
        private readonly string $secretKey,
        private readonly int $timeoutSeconds = 10,
    ) {
        if ($this->baseUrl === '' || $this->secretKey === '') {
            throw new InvalidArgumentException('baseUrl and secretKey are required');
        }
    }

    /**
     * Build launch URL for a game session.
     * The provider redirects the player to this URL.
     */
    public function createLaunchUrl(array $payload): string
    {
        $required = ['player_id', 'game_id', 'currency', 'locale'];
        foreach ($required as $field) {
            if (empty($payload[$field])) {
                throw new InvalidArgumentException("missing field: {$field}");
            }
        }

        $payload['timestamp'] = time();
        $payload['signature'] = $this->sign($payload);

        return rtrim($this->baseUrl, '/') . '/launch?' . http_build_query($payload);
    }

    /**
     * Verify incoming provider webhook (bet / win / rollback).
     * Uses HMAC-SHA256 with constant-time comparison.
     */
    public function verifyWebhook(string $rawBody, string $signatureHeader): bool
    {
        $computed = hash_hmac('sha256', $rawBody, $this->secretKey);
        return hash_equals($computed, $signatureHeader);
    }

    /**
     * Process a transaction callback and return the wallet response.
     * Idempotency is enforced by transaction_id at the storage layer.
     */
    public function handleTransaction(array $tx, callable $walletHandler): array
    {
        $required = ['transaction_id', 'round_id', 'player_id', 'action', 'bet_amount', 'win_amount', 'currency'];
        foreach ($required as $field) {
            if (!array_key_exists($field, $tx)) {
                throw new InvalidArgumentException("missing transaction field: {$field}");
            }
        }

        $balance = $walletHandler($tx);

        return [
            'status'         => 'OK',
            'transaction_id' => $tx['transaction_id'],
            'balance'        => $balance,
            'currency'       => $tx['currency'],
        ];
    }

    private function sign(array $payload): string
    {
        ksort($payload);
        return hash_hmac('sha256', json_encode($payload, JSON_UNESCAPED_SLASHES), $this->secretKey);
    }
}

// --- Minimal usage example (CLI) ---
if (PHP_SAPI === 'cli' && realpath($argv[0]) === __FILE__) {
    $client = new SlotApiClient(
        baseUrl:   getenv('SLOT_API_BASE_URL') ?: 'YOUR_API_BASE_URL',
        secretKey: getenv('SLOT_API_SECRET')   ?: 'YOUR_SECRET_KEY',
    );

    $url = $client->createLaunchUrl([
        'player_id' => 'usr_104928',
        'game_id'   => 'wanted_dead_or_a_wild',
        'currency'  => 'USDT',
        'locale'    => 'en',
    ]);

    echo $url, PHP_EOL;
}