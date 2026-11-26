<?php

namespace App\Services;

final class ContentUploadRuntimeDiagnostics
{
    public function record(string $stage, \Throwable $exception): void
    {
        $payload = json_encode([
            'timestamp' => now()->toISOString(),
            'stage' => $stage,
            'exception' => $exception::class,
            'reason' => $exception->getMessage(),
        ], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
        if (! is_string($payload)) {
            return;
        }

        $directory = storage_path('runtime');
        if ((is_dir($directory) || @mkdir($directory, 0700, true)) && ! is_link($directory)) {
            @file_put_contents($directory.DIRECTORY_SEPARATOR.'content-upload-diagnostics.jsonl', $payload.PHP_EOL, FILE_APPEND | LOCK_EX);
        }
    }
}
