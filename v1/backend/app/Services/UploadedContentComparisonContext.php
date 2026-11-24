<?php

namespace App\Services;

use App\Models\ResearchDocument;
use App\Models\User;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Str;

/** Encrypted, short-lived comparison contexts kept outside cache and the DB. */
class UploadedContentComparisonContext
{
    /** @param list<array<string, mixed>> $matches
     * @param  list<array<string, mixed>>  $resources
     * @return array{id: string, expires_at: string, default_candidate_id: ?int, selections: array<int, string>}|null
     */
    public function create(User $user, string $sourceText, array $matches, array $resources): ?array
    {
        try {
            $candidates = [];
            $selections = [];
            foreach ($matches as $rank => $match) {
                $candidate = $match['research'] ?? null;
                $resource = $resources[$rank] ?? null;
                $provenance = $match['comparison_provenance'] ?? null;
                if (! $candidate instanceof ResearchDocument || ! is_array($resource) || ! is_array($provenance)
                    || ! is_string($provenance['candidate_body_sha256'] ?? null)
                    || ! is_string($provenance['candidate_body'] ?? null)
                    || ! is_string($provenance['candidate_scope'] ?? null)
                    || ! is_string($provenance['candidate_scope_sha256'] ?? null)
                    || ! is_int($provenance['candidate_scope_start'] ?? null)
                    || ! is_int($provenance['candidate_scope_end'] ?? null)) {
                    continue;
                }
                $candidateId = (int) $candidate->getKey();
                $token = $this->selectionToken();
                $candidates[(string) $candidateId] = [
                    'token' => $token,
                    'rank' => $rank + 1,
                    'study' => $resource,
                    'snapshot' => $this->snapshot($candidate),
                    'candidate_body_sha256' => $provenance['candidate_body_sha256'],
                    'candidate_body' => $provenance['candidate_body'],
                    'candidate_scope' => $provenance['candidate_scope'],
                    'candidate_scope_sha256' => $provenance['candidate_scope_sha256'],
                    'candidate_scope_start' => $provenance['candidate_scope_start'],
                    'candidate_scope_end' => $provenance['candidate_scope_end'],
                ];
                $selections[$candidateId] = $token;
            }
            if ($candidates === []) {
                return null;
            }
            $id = (string) Str::uuid();
            $expiresAt = now()->addSeconds($this->ttlSeconds());
            $payload = [
                'version' => 3,
                'user_id' => (string) $user->getKey(),
                'expires_at' => $expiresAt->toISOString(),
                'source_text' => $sourceText,
                'source_body_sha256' => hash('sha256', $sourceText),
                'source_scope' => $this->sourceScope($matches),
                'source_scope_sha256' => $this->sourceScopeSha256($matches),
                'source_scope_start' => $this->sourceScopeBoundary($matches, 'source_scope_start'),
                'source_scope_end' => $this->sourceScopeBoundary($matches, 'source_scope_end'),
                'candidates' => $candidates,
            ];
            $encrypted = Crypt::encryptString(json_encode($payload, JSON_THROW_ON_ERROR));
            $this->withStoreLock(function () use ($user, $id, $encrypted): void {
                $this->pruneExpiredUnlocked();
                $this->ensureCapacity($user, strlen($encrypted));
                $this->write($this->contextPath($user, $id), $encrypted);
            });

            return ['id' => $id, 'expires_at' => $expiresAt->toISOString(), 'default_candidate_id' => array_key_first($selections), 'selections' => $selections];
        } catch (\Throwable $exception) {
            throw new ContentComparisonContextUnavailableException(previous: $exception);
        }
    }

    /** @return array{state: 'ready'|'unavailable', payload?: array<string, mixed>} */
    public function get(User $user, string $id): array
    {
        if (preg_match('/\A[0-9a-f-]{36}\z/i', $id) !== 1) {
            return ['state' => 'unavailable'];
        }
        try {
            $this->pruneExpired();
            $path = $this->contextPath($user, $id);
            if (! File::isFile($path)) {
                return ['state' => 'unavailable'];
            }
            $payload = json_decode(Crypt::decryptString($this->read($path)), true, 512, JSON_THROW_ON_ERROR);
            if (! is_array($payload) || ($payload['user_id'] ?? null) !== (string) $user->getKey()
                || ! is_string($payload['expires_at'] ?? null) || ! is_array($payload['candidates'] ?? null)
                || ! is_string($payload['source_text'] ?? null) || ! is_string($payload['source_scope'] ?? null)
                || now()->greaterThanOrEqualTo($payload['expires_at'])) {
                $this->delete($path);

                return ['state' => 'unavailable'];
            }

            return ['state' => 'ready', 'payload' => $payload];
        } catch (\Throwable) {
            return ['state' => 'unavailable'];
        }
    }

    /** @return array<string, mixed> */
    public function snapshot(ResearchDocument $candidate): array
    {
        $projection = $candidate->relationLoaded('manuscriptSearchDocument') ? $candidate->getRelation('manuscriptSearchDocument') : null;

        return [
            'study' => hash('sha256', json_encode([$candidate->title, $candidate->abstract, $candidate->keywords, $candidate->publication_year, $candidate->submission_status, $candidate->archive_status, $candidate->visibility, $candidate->deleted_at?->toISOString()], JSON_THROW_ON_ERROR)),
            'projection_id' => $projection?->id,
            'projection_status' => $projection?->extraction_status,
            'projection_source_sha256' => $projection?->source_sha256,
            'projection_body_sha256' => is_string($projection?->body_text) ? hash('sha256', $projection->body_text) : null,
            'projection_extractor_version' => $projection?->extractor_version,
            'current_final_files' => $candidate->files->where('document_type', 'final_manuscript')->where('is_current', true)->sortBy('id')->map(fn ($file): array => ['id' => (int) $file->id, 'sha256' => $file->content_sha256])->values()->all(),
        ];
    }

    /** @param list<array<string, mixed>> $matches */
    private function sourceScope(array $matches): string
    {
        foreach ($matches as $match) {
            $scope = $match['comparison_provenance']['source_scope'] ?? null;
            if (is_string($scope) && $scope !== '') {
                return $scope;
            }
        }
        throw new \RuntimeException('Missing scoring source scope.');
    }

    /** @param list<array<string, mixed>> $matches */
    private function sourceScopeSha256(array $matches): string
    {
        foreach ($matches as $match) {
            $digest = $match['comparison_provenance']['source_scope_sha256'] ?? null;
            if (is_string($digest) && preg_match('/\A[a-f0-9]{64}\z/', $digest) === 1) {
                return $digest;
            }
        }

        throw new \RuntimeException('Missing scoring source scope digest.');
    }

    /** @param list<array<string, mixed>> $matches */
    private function sourceScopeBoundary(array $matches, string $key): int
    {
        foreach ($matches as $match) {
            $boundary = $match['comparison_provenance'][$key] ?? null;
            if (is_int($boundary) && $boundary >= 0) {
                return $boundary;
            }
        }

        throw new \RuntimeException('Missing scoring source scope boundary.');
    }

    private function ttlSeconds(): int
    {
        return min(900, max(1, (int) config('researchnav.similarity.upload_text_cache_ttl_seconds')));
    }

    private function root(): string
    {
        $root = storage_path('app/private/similarity-content-comparison');
        if (! File::isDirectory($root) && ! File::makeDirectory($root, 0700, true)) {
            throw new \RuntimeException('Cannot create comparison context store.');
        }
        if (is_link($root)) {
            throw new \RuntimeException('Invalid comparison context store.');
        }

        return $root;
    }

    private function contextPath(User $user, string $id): string
    {
        $appKey = (string) config('app.key');
        if ($appKey === '') {
            throw new \RuntimeException('Application key is unavailable.');
        }

        return $this->root().DIRECTORY_SEPARATOR.hash_hmac('sha256', implode("\0", ['v2', (string) $user->getKey(), $id]), $appKey).'.context';
    }

    private function write(string $path, string $contents): void
    {
        $temporary = $path.'.tmp.'.bin2hex(random_bytes(8));
        $handle = @fopen($temporary, 'x+b');
        if ($handle === false) {
            throw new \RuntimeException('Cannot create comparison context.');
        }
        try {
            @chmod($temporary, 0600);
            if (! flock($handle, LOCK_EX) || fwrite($handle, $contents) !== strlen($contents) || ! fflush($handle)) {
                throw new \RuntimeException('Cannot write comparison context.');
            }
            flock($handle, LOCK_UN);
            fclose($handle);
            $handle = null;
            if (! @rename($temporary, $path)) {
                throw new \RuntimeException('Cannot publish comparison context.');
            }
            @chmod($path, 0600);
        } finally {
            if (is_resource($handle)) {
                flock($handle, LOCK_UN);
                fclose($handle);
            }
            if (File::exists($temporary)) {
                @unlink($temporary);
            }
        }
    }

    private function delete(string $path): void
    {
        $handle = @fopen($path, 'c+b');
        if ($handle === false) {
            return;
        }
        try {
            if (! flock($handle, LOCK_EX)) {
                throw new \RuntimeException('Cannot lock comparison context.');
            }
            if (File::isFile($path) && ! @unlink($path)) {
                throw new \RuntimeException('Cannot delete comparison context.');
            }
        } finally {
            flock($handle, LOCK_UN);
            fclose($handle);
        }
    }

    /** Safely remove expired or unreadable published context files. */
    public function pruneExpired(): void
    {
        $this->withStoreLock(fn () => $this->pruneExpiredUnlocked());
    }

    private function pruneExpiredUnlocked(): void
    {
        foreach (File::glob($this->root().DIRECTORY_SEPARATOR.'*.context') ?: [] as $path) {
            try {
                $payload = json_decode(Crypt::decryptString($this->read($path)), true, 512, JSON_THROW_ON_ERROR);
                if (! is_array($payload) || ! is_string($payload['expires_at'] ?? null) || now()->greaterThanOrEqualTo($payload['expires_at'])) {
                    $this->delete($path);
                }
            } catch (\Throwable) {
                $this->delete($path);
            }
        }
        $oldestAllowed = time() - $this->ttlSeconds() - 60;
        foreach (File::glob($this->root().DIRECTORY_SEPARATOR.'*.context.tmp.*') ?: [] as $path) {
            if (File::isFile($path) && File::lastModified($path) <= $oldestAllowed) {
                $this->delete($path);
            }
        }
    }

    private function withStoreLock(callable $callback): mixed
    {
        $path = $this->root().DIRECTORY_SEPARATOR.'.store.lock';
        $handle = @fopen($path, 'c+b');
        if ($handle === false) {
            throw new \RuntimeException('Cannot open comparison context store lock.');
        }
        try {
            if (! flock($handle, LOCK_EX)) {
                throw new \RuntimeException('Cannot lock comparison context store.');
            }

            return $callback();
        } finally {
            flock($handle, LOCK_UN);
            fclose($handle);
        }
    }

    private function read(string $path): string
    {
        $handle = @fopen($path, 'rb');
        if ($handle === false) {
            throw new \RuntimeException('Cannot read comparison context.');
        }
        try {
            if (! flock($handle, LOCK_SH)) {
                throw new \RuntimeException('Cannot lock comparison context.');
            }
            $contents = stream_get_contents($handle);
            if (! is_string($contents)) {
                throw new \RuntimeException('Cannot read comparison context.');
            }

            return $contents;
        } finally {
            flock($handle, LOCK_UN);
            fclose($handle);
        }
    }

    private function ensureCapacity(User $user, int $newBytes): void
    {
        $globalCount = 0;
        $globalBytes = 0;
        $userCount = 0;
        $userBytes = 0;
        foreach (File::glob($this->root().DIRECTORY_SEPARATOR.'*.context') ?: [] as $path) {
            $bytes = File::size($path);
            $globalCount++;
            $globalBytes += $bytes;
            try {
                $payload = json_decode(Crypt::decryptString($this->read($path)), true, 512, JSON_THROW_ON_ERROR);
                if (is_array($payload) && ($payload['user_id'] ?? null) === (string) $user->getKey()) {
                    $userCount++;
                    $userBytes += $bytes;
                }
            } catch (\Throwable) {
                $this->delete($path);
            }
        }
        if ($globalCount >= $this->maximumGlobalContexts() || $globalBytes + $newBytes > $this->maximumGlobalBytes()
            || $userCount >= $this->maximumUserContexts() || $userBytes + $newBytes > $this->maximumUserBytes()) {
            throw new \RuntimeException('Comparison context capacity exceeded.');
        }
    }

    private function maximumUserContexts(): int
    {
        return min(100, max(1, (int) config('researchnav.similarity.comparison_context_maximum_per_user')));
    }

    private function maximumGlobalContexts(): int
    {
        return min(10000, max(1, (int) config('researchnav.similarity.comparison_context_maximum_global')));
    }

    private function maximumUserBytes(): int
    {
        return min(128 * 1024 * 1024, max(1, (int) config('researchnav.similarity.comparison_context_maximum_user_bytes')));
    }

    private function maximumGlobalBytes(): int
    {
        return min(1024 * 1024 * 1024, max(1, (int) config('researchnav.similarity.comparison_context_maximum_global_bytes')));
    }

    private function selectionToken(): string
    {
        return rtrim(strtr(base64_encode(random_bytes(32)), '+/', '-_'), '=');
    }
}
