<?php

namespace App\Services;

use App\Models\ResearchDocument;
use App\Models\User;
use Illuminate\Contracts\Session\Session;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Str;

/** Encrypted, short-lived comparison contexts kept outside cache and the DB. */
class UploadedContentComparisonContext
{
    private const SESSION_KEY = 'similarity.content_comparison.active_id';

    private const SESSION_BINDING_KEY = 'similarity.content_comparison.binding';

    /** @param list<array<string, mixed>> $matches
     * @param  list<array<string, mixed>>  $resources
     * @return array{id: string, default_candidate_id: ?int, selections: array<int, string>}|null
     */
    public function create(User $user, string $sessionId, string $sourceText, array $matches, array $resources): ?array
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
                    'paragraph_matches' => $match['content_checker_metadata']['paragraph_matches'] ?? [],
                ];
                $selections[$candidateId] = $token;
            }
            if ($candidates === []) {
                return null;
            }
            $id = (string) Str::uuid();
            $payload = [
                'version' => 4,
                'user_id' => (string) $user->getKey(),
                'session_fingerprint' => $this->sessionFingerprint($sessionId),
                'created_at' => now()->toISOString(),
                'source_text' => $sourceText,
                'source_body_sha256' => hash('sha256', $sourceText),
                'source_scope' => $this->sourceScope($matches),
                'source_scope_sha256' => $this->sourceScopeSha256($matches),
                'source_scope_start' => $this->sourceScopeBoundary($matches, 'source_scope_start'),
                'source_scope_end' => $this->sourceScopeBoundary($matches, 'source_scope_end'),
                'candidates' => $candidates,
            ];
            $encrypted = Crypt::encryptString(json_encode($payload, JSON_THROW_ON_ERROR));
            $this->withStoreLock(function () use ($user, $sessionId, $id, $encrypted): void {
                $this->pruneExpiredUnlocked();

                $newPath = $this->contextPath($user, $id);

                $this->ensureCapacity($user, $sessionId, strlen($encrypted));

                $this->write($newPath, $encrypted);

                try {
                    $this->removePreviousSessionContexts($user, $sessionId, $newPath);
                } catch (\Throwable $exception) {
                    $this->delete($newPath);

                    throw $exception;
                }
            });

            return ['id' => $id, 'default_candidate_id' => array_key_first($selections), 'selections' => $selections];
        } catch (\Throwable $exception) {
            throw new ContentComparisonContextUnavailableException(previous: $exception);
        }
    }

    /** @return array{state: 'ready'|'unavailable', payload?: array<string, mixed>} */
    public function get(User $user, string $sessionId, string $activeId, string $id): array
    {
        if ($activeId !== $id || preg_match('/\A[0-9a-f-]{36}\z/i', $id) !== 1) {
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
                || ! hash_equals((string) ($payload['session_fingerprint'] ?? ''), $this->sessionFingerprint($sessionId))
                || ! is_array($payload['candidates'] ?? null)
                || ! is_string($payload['source_text'] ?? null) || ! is_string($payload['source_scope'] ?? null)
                || ! is_string($payload['created_at'] ?? null)) {
                $this->delete($path);

                return ['state' => 'unavailable'];
            }

            return ['state' => 'ready', 'payload' => $payload];
        } catch (\Throwable) {
            return ['state' => 'unavailable'];
        }
    }

    public function activate(string $id, Session $session): void
    {
        $session->put(self::SESSION_KEY, $id);
        $session->save();
    }

    public function replace(string $id, User $user, string $sessionId, Session $session): void
    {
        $previousId = $this->activeId($session);
        $this->activate($id, $session);
        if ($previousId !== '' && ! hash_equals($previousId, $id)) {
            $this->deleteSessionContext($user, $sessionId, $previousId);
        }
    }

    public function activeId(Session $session): string
    {
        $id = $session->get(self::SESSION_KEY);

        return is_string($id) ? $id : '';
    }

    public function sessionBinding(Session $session): string
    {
        $binding = $session->get(self::SESSION_BINDING_KEY);
        if (! is_string($binding) || $binding === '') {
            $binding = bin2hex(random_bytes(32));
            $session->put(self::SESSION_BINDING_KEY, $binding);
            $session->save();
        }

        return $binding;
    }

    public function clear(User $user, string $sessionId, Session $session, ?string $id = null): void
    {
        $activeId = $this->activeId($session);
        if ($activeId === '' || ($id !== null && ! hash_equals($activeId, $id))) {
            return;
        }
        $session->forget(self::SESSION_KEY);
        $session->save();

        $this->deleteSessionContext($user, $sessionId, $activeId);
    }

    private function deleteSessionContext(User $user, string $sessionId, string $id): void
    {
        $path = $this->contextPath($user, $id);
        if (! File::isFile($path)) {
            return;
        }
        try {
            $payload = json_decode(Crypt::decryptString($this->read($path)), true, 512, JSON_THROW_ON_ERROR);
            if (is_array($payload)
                && ($payload['user_id'] ?? null) === (string) $user->getKey()
                && hash_equals((string) ($payload['session_fingerprint'] ?? ''), $this->sessionFingerprint($sessionId))) {
                $this->delete($path);
            }
        } catch (\Throwable) {
            $this->delete($path);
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
                if (! is_array($payload) || ! is_string($payload['created_at'] ?? null)
                    || now()->getTimestamp() - strtotime($payload['created_at']) > $this->abandonedContextSeconds()) {
                    $this->delete($path);
                }
            } catch (\Throwable) {
                $this->delete($path);
            }
        }
        $oldestAllowed = time() - $this->abandonedContextSeconds() - 60;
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

    private function ensureCapacity(User $user, string $sessionId, int $newBytes): void
    {
        $globalCount = 0;
        $globalBytes = 0;

        foreach (File::glob($this->root().DIRECTORY_SEPARATOR.'*.context') ?: [] as $path) {
            $bytes = File::size($path);
            $payload = json_decode(
                Crypt::decryptString($this->read($path)),
                true,
                512,
                JSON_THROW_ON_ERROR
            );

            if (is_array($payload)
                && ($payload['user_id'] ?? null) === (string) $user->getKey()
                && hash_equals((string) ($payload['session_fingerprint'] ?? ''), $this->sessionFingerprint($sessionId))) {
                continue;
            }

            $globalCount++;
            $globalBytes += $bytes;
        }

        if ($newBytes > $this->maximumUserBytes()
            || $globalCount >= $this->maximumGlobalContexts()
            || $globalBytes + $newBytes > $this->maximumGlobalBytes()) {
            throw new \RuntimeException(
                'Comparison context capacity exceeded.'
            );
        }
    }

    private function removePreviousSessionContexts(
        User $user,
        string $sessionId,
        string $keepPath
    ): void {
        foreach (File::glob($this->root().DIRECTORY_SEPARATOR.'*.context') ?: [] as $path) {
            if ($path === $keepPath) {
                continue;
            }

            $payload = json_decode(
                Crypt::decryptString($this->read($path)),
                true,
                512,
                JSON_THROW_ON_ERROR
            );

            if (is_array($payload)
                && ($payload['user_id'] ?? null) === (string) $user->getKey()
                && hash_equals((string) ($payload['session_fingerprint'] ?? ''), $this->sessionFingerprint($sessionId))) {
                $this->delete($path);

                clearstatcache(true, $path);

                if (File::exists($path)) {
                    throw new \RuntimeException(
                        'Cannot remove previous comparison context.'
                    );
                }
            }
        }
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

    private function sessionFingerprint(string $sessionId): string
    {
        return hash_hmac('sha256', "content-comparison-session\0".$sessionId, (string) config('app.key'));
    }

    private function abandonedContextSeconds(): int
    {
        return min(7 * 24 * 3600, max(3600, (int) config('session.lifetime', 120) * 60));
    }
}
