<?php

namespace App\Services;

use App\Contracts\SimilarityProcess;
use App\Models\ResearchDocument;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Http;
use JsonException;
use Symfony\Component\Process\Process;

class SimilarityProcessRunner implements SimilarityProcess
{
    public function __construct(
        private readonly ?ManuscriptSimilarityContentService $content = null,
        private readonly ?SimilarityScorePolicy $policy = null,
    ) {}

    /**
     * @param  Collection<int, ResearchDocument>  $candidates
     * @return array<int, array<string, mixed>>
     */
    public function run(ResearchDocument $source, Collection $candidates): array
    {
        $content = ($this->content ?? app(ManuscriptSimilarityContentService::class))->contentFor($source, $candidates);
        $decoded = $this->execute([
            'source' => $this->record($source, $content['source']['text']),
            'candidates' => $candidates->map(
                fn (ResearchDocument $candidate): array => $this->record(
                    $candidate,
                    $content['candidates'][(int) $candidate->id]['text'] ?? null,
                ),
            )->all(),
        ]);

        $results = collect($this->validateOutput($decoded, $candidates))
            ->map(function (array $result) use ($content): array {
                $candidateContent = $content['candidates'][(int) $result['matched_research_id']];
                $contentScore = $content['source']['text'] !== null && $candidateContent !== null
                    ? $result['content_similarity_score']
                    : null;
                $calculated = ($this->policy ?? app(SimilarityScorePolicy::class))->evaluate(
                    $result['title_similarity_score'], $contentScore,
                );

                return [
                    ...$result,
                    'content_similarity_score' => $contentScore,
                    // No FastText score means no worker-supplied contextual
                    // text is trusted; retain only the stable public copy.
                    'contextual_analysis' => $result['fasttext_score'] === null
                        ? 'FastText supporting context unavailable.'
                        : $result['contextual_analysis'],
                ] + $calculated + [
                    'score_status' => $calculated['overall_similarity_score'] === null ? 'content_unavailable' : 'scored',
                    'source_content_sha256' => $content['source']['sha256'] ?? null,
                    'source_input_fingerprint' => $content['source']['fingerprint'] ?? null,
                    'matched_content_sha256' => $candidateContent['sha256'] ?? null,
                ];
            });

        return $results
            ->sort(fn (array $left, array $right): int => $this->compareRankedResults($left, $right))
            ->values()
            ->all();
    }

    /**
     * Run the sessionless public-query protocol. FastText support is optional
     * for this protocol and a missing model is represented by null output.
     *
     * @param  Collection<int, ResearchDocument>  $candidates
     * @return array<int, array<string, mixed>>
     */
    public function runQuery(string $query, Collection $candidates): array
    {
        $decoded = $this->execute([
            'query' => $query,
            'candidates' => $candidates->map(fn (ResearchDocument $candidate): array => $this->queryRecord($candidate))->values()->all(),
        ]);

        $policy = $this->policy ?? app(SimilarityScorePolicy::class);

        return collect($this->validateQueryOutput($decoded, $candidates))
            ->map(function (array $result) use ($policy): array {
                $calculated = $policy->evaluate($result['title_similarity_score'], $result['content_similarity_score']);

                return $result + $calculated + [
                    'score_status' => $calculated['overall_similarity_score'] === null ? 'content_unavailable' : 'scored',
                ];
            })
            ->sort(fn (array $left, array $right): int => $this->compareRankedResults($left, $right))
            ->values()
            ->all();
    }

    /**
     * Run a title-only query. Candidate manuscript text is deliberately omitted
     * so this path cannot calculate or use content similarity.
     *
     * @param  Collection<int, ResearchDocument>  $candidates
     * @return array<int, array<string, mixed>>
     */
    public function runTitleQuery(string $query, Collection $candidates): array
    {
        $decoded = $this->execute([
            'query' => $query,
            'candidates' => $candidates->map(fn (ResearchDocument $candidate): array => $this->record($candidate))->values()->all(),
        ]);
        $policy = $this->policy ?? app(SimilarityScorePolicy::class);

        return collect($this->validateQueryOutput($decoded, $candidates))
            ->map(function (array $result) use ($policy): array {
                $score = SimilarityScorePolicy::blendStandalone(
                    $result['title_similarity_score'],
                    $result['fasttext_support_score'],
                );
                $calculated = $policy->evaluate($score, null);
                $standalone = $policy->evaluateStandalone($score, true);

                return [
                    ...$result,
                    ...$calculated,
                    ...$standalone,
                    'title_similarity_score' => $score,
                    'score_status' => 'title_only',
                ];
            })
            ->sortByDesc('title_similarity_score')
            ->values()
            ->all();
    }

    /**
     * Compare typed keywords only with trusted cached candidate content.
     *
     * @param  Collection<int, ResearchDocument>  $candidates
     * @return array<int, array<string, mixed>>
     */
    public function runContentTextQuery(string $query, Collection $candidates): array
    {
        return $this->runStandaloneContentQuery('query', $query, $candidates);
    }

    /**
     * Compare extracted upload text with trusted cached candidate content.
     *
     * @param  Collection<int, ResearchDocument>  $candidates
     * @return array<int, array<string, mixed>>
     */
    /** @param list<string> $uploadedFileHashes */
    public function runUploadedContentQuery(string $uploadedContent, Collection $candidates, array $uploadedFileHashes = [], ?ContentCheckerDeadline $deadline = null): array
    {
        $deadline ??= new ContentCheckerDeadline(
            max(1, min(210, (int) config('researchnav.similarity.content_request_budget_seconds', 210))),
        );
        $deadline->checkpoint();

        $shortlistSize = min(100, max(10, (int) config('researchnav.similarity.content_shortlist_size')));
        $coarseContent = $candidates->mapWithKeys(fn (ResearchDocument $candidate): array => [
            (int) $candidate->id => $candidate->manuscriptSearchDocument?->body_text,
        ])->all();
        $coarsePayload = [
            'uploaded_content' => $uploadedContent,
            'include_paragraph_matches' => false,
            'candidates' => $candidates->map(fn (ResearchDocument $candidate): array => [
                'id' => (int) $candidate->id,
                'title' => $candidate->title,
                'content' => $coarseContent[(int) $candidate->id] ?? null,
            ])->filter(fn (array $candidate): bool => is_string($candidate['content']) && trim($candidate['content']) !== '')->values()->all(),
        ];
        $coarse = collect($this->validateUploadedContentOutput($this->executeUploadedContent($coarsePayload, 'stage_a', $deadline), $candidates))
            ->sortBy([['content_similarity_score', 'desc'], ['matched_research_id', 'asc']]);
        $candidateContent = [];
        $comparisonBodies = [];
        $projections = app(ManuscriptSearchProjectionService::class);
        $exactIds = $candidates->filter(fn (ResearchDocument $candidate): bool => $projections->hasCurrentSourceHash($candidate, $uploadedFileHashes))
            ->pluck('id')->map(fn ($id): int => (int) $id);
        $shortlistIds = $coarse->pluck('matched_research_id')->map(fn ($id): int => (int) $id)
            ->take($shortlistSize)->merge($exactIds)->unique()->sort()->values();
        $shortlist = $candidates->filter(fn (ResearchDocument $candidate): bool => $shortlistIds->contains((int) $candidate->id))->values();
        $extractionBudget = min(180, max(1, (int) config('researchnav.similarity.canonical_extraction_budget_seconds')));
        $extractionStarted = hrtime(true);
        $extractionAllowance = $deadline->limit(
            $extractionBudget,
            10.0,
        );

        $extractionDeadline = $extractionStarted
            + (int) ($extractionAllowance * 1_000_000_000);
        $canonicalCache = [];
        $diagnostics = [
            'total_eligible_repository_candidates' => $candidates->count(),
            'stage_a_candidate_count' => count($coarsePayload['candidates']),
            'shortlist_size' => $shortlist->count(),
            'healthy_projections_reused' => 0,
            'flattened_shortlisted_reextracted' => 0,
            'identical_hash_extractions_reused' => 0,
            'extraction_failures_or_timeouts' => 0,
            'degraded_candidates' => 0,
        ];
        foreach ($shortlist as $candidate) {
            $projection = $candidate->manuscriptSearchDocument;
            $hasExactSource = $exactIds->contains((int) $candidate->id);
            $hasCurrentFiles = $candidate->files->contains(
                fn ($file): bool => $file->is_current && $file->document_type === 'final_manuscript',
            );
            $current = ! $hasCurrentFiles || $projections->isCurrentReadyProjection($candidate, $projection);
            $projected = $current ? $projection->body_text : null;
            $flattened = is_string($projected)
                && mb_strlen($projected) >= 2000
                && preg_match('/\R\s*\R/u', $projected) !== 1;
            if ($hasExactSource) {
                $candidateContent[(int) $candidate->id] = $uploadedContent;
                $comparisonBodies[(int) $candidate->id] = is_string($projected) && trim($projected) !== ''
                    ? $projected
                    : $uploadedContent;
                $diagnostics['identical_hash_extractions_reused']++;
            } elseif (! $flattened) {
                $candidateContent[(int) $candidate->id] = $projected;
                $comparisonBodies[(int) $candidate->id] = $projected;
                $diagnostics['healthy_projections_reused']++;
            } elseif (($remainingNanoseconds = $extractionDeadline - hrtime(true)) > 0) {
                $cacheKey = (string) ($projection?->source_sha256 ?: 'candidate:'.$candidate->id);
                $remainingSeconds = $remainingNanoseconds / 1_000_000_000;
                $canonicalCache[$cacheKey] ??= $projections->currentCanonicalText($candidate, $remainingSeconds);
                $candidateContent[(int) $candidate->id] = $canonicalCache[$cacheKey];
                $comparisonBodies[(int) $candidate->id] = $canonicalCache[$cacheKey];
                if (is_string($canonicalCache[$cacheKey]) && $canonicalCache[$cacheKey] !== '') {
                    $diagnostics['flattened_shortlisted_reextracted']++;
                } else {
                    $diagnostics['extraction_failures_or_timeouts']++;
                    $diagnostics['degraded_candidates']++;
                }
            } else {
                $candidateContent[(int) $candidate->id] = null;
                $comparisonBodies[(int) $candidate->id] = null;
                $diagnostics['extraction_failures_or_timeouts']++;
                $diagnostics['degraded_candidates']++;
            }
        }
        $payload = [
            'uploaded_content' => $uploadedContent,
            'include_paragraph_matches' => true,
            'candidates' => $shortlist->map(function (ResearchDocument $candidate) use ($candidateContent): array {
                return ['id' => (int) $candidate->id, 'title' => $candidate->title, 'content' => $candidateContent[(int) $candidate->id] ?? null];
            })->filter(fn (array $candidate): bool => is_string($candidate['content']) && trim($candidate['content']) !== '')->values()->all(),
        ];
        $diagnostics['total_canonical_extraction_seconds'] = round(
            (hrtime(true) - $extractionStarted) / 1_000_000_000,
            6,
        );

        $deadline->checkpoint();

        $decoded = $this->executeUploadedContent($payload, 'stage_b', $deadline);
        $deadline->checkpoint();
        $diagnostics['final_scoring_completed_before_request_budget'] = $deadline->remaining() > 0.0;
        $policy = $this->policy ?? app(SimilarityScorePolicy::class);

        $ranked = collect($this->validateUploadedContentOutput($decoded, $shortlist))
            ->map(function (array $result) use ($policy): array {
                $score = $result['content_similarity_score'];
                if ($result['exact_content_match']) {
                    $score = '1.000000000000';
                } elseif ($score === '1.000000000000') {
                    $score = '0.999999999999';
                }

                return [
                    ...$result,
                    ...$policy->evaluateStandalone($score, false),
                    'title_similarity_score' => $score,
                    'content_similarity_score' => $score,
                    'score_status' => 'scored',
                ];
            })
            ->map(function (array $result): array {
                unset($result['exact_content_match']);

                return $result;
            })
            ->sortBy([
                ['content_similarity_score', 'desc'],
                ['matched_research_id', 'asc'],
            ])
            ->values()
            ->all();
        foreach ($ranked as &$rankedResult) {
            $rankedResult['content_checker_diagnostics'] = $diagnostics;
        }
        unset($rankedResult);
        $scoredBodies = [];
        foreach ($ranked as $result) {
            $id = (int) $result['matched_research_id'];
            if (is_string($comparisonBodies[$id] ?? null)) {
                $scoredBodies[$id] = $comparisonBodies[$id];
            }
        }
        // Resolve provenance in one bounded worker invocation.
        // Invalid candidate scopes retain their existing full-body fallback.
        try {
            if (config('researchnav.similarity.comparison_scope_failure_for_testing')) {
                throw new SimilarityProcessException('Simulated comparison scope failure.');
            }

            $bodies = [0 => $uploadedContent] + $scoredBodies;

            try {
                $scopes = $this->uploadedComparisonScopes(
                    $bodies,
                    $deadline,
                );
            } catch (\Throwable) {
                $scopes = [];

                // Recover valid provenance without repeating scoring.
                foreach ($bodies as $id => $body) {
                    try {
                        $remaining = $deadline->remaining(2.0);

                        if ($remaining < 1.0) {
                            break;
                        }

                        $scopeDeadline = new ContentCheckerDeadline(
                            min(3.0, $remaining),
                        );

                        $scopes += $this->uploadedComparisonScopes(
                            [$id => $body],
                            $scopeDeadline,
                        );
                    } catch (\Throwable) {
                        if ($id === 0) {
                            break;
                        }
                    }

                    if ($id === 0 && ! isset($scopes[0])) {
                        break;
                    }
                }
            }

            $sourceScope = $scopes[0] ?? null;

            if ($sourceScope === null) {
                return $ranked;
            }
        } catch (\Throwable) {
            return $ranked;
        }

        $candidateScopes = [];

        foreach ($scoredBodies as $id => $body) {
            $candidateScopes[$id] = $scopes[$id] ?? [
                'text' => $body,
                'start' => 0,
                'end' => mb_strlen($body),
            ];
        }

        return array_map(function (array $result) use ($scoredBodies, $sourceScope, $candidateScopes, $uploadedContent): array {
            $id = (int) $result['matched_research_id'];
            $body = $scoredBodies[$id] ?? null;
            $scope = $candidateScopes[$id] ?? null;
            if (! is_string($body) || ! is_array($scope)) {
                return $result;
            }

            return $result + ['comparison_provenance' => [
                'source_body_sha256' => hash('sha256', $uploadedContent),
                'source_scope' => $sourceScope['text'],
                'source_scope_sha256' => hash('sha256', $sourceScope['text']),
                'source_scope_start' => $sourceScope['start'],
                'source_scope_end' => $sourceScope['end'],
                'candidate_body_sha256' => hash('sha256', $body),
                // Retained only by the encrypted, user-scoped context; never
                // serialized in the score response.
                'candidate_body' => $body,
                'candidate_scope' => $scope['text'],
                'candidate_scope_sha256' => hash('sha256', $scope['text']),
                'candidate_scope_start' => $scope['start'],
                'candidate_scope_end' => $scope['end'],
            ]];
        }, $ranked);
    }

    /**
     * @param  array<int, string>  $bodies
     * @return array<int, array{text: string, start: int, end: int}>
     */
    private function uploadedComparisonScopes(
        array $bodies,
        ContentCheckerDeadline $deadline,
    ): array {
        $records = [];

        foreach ($bodies as $id => $body) {
            $records[] = [
                'id' => (int) $id,
                'text' => $body,
            ];
        }

        $decoded = $this->execute(
            ['comparison_scopes' => $records],
            false,
            'comparison_scopes',
            $deadline,
        );

        if (array_keys($decoded) !== ['scopes']
            || ! is_array($decoded['scopes'])
            || count($decoded['scopes']) !== count($records)) {
            throw new SimilarityProcessException(
                'Similarity comparison provenance is invalid.'
            );
        }

        $scopes = [];
        $seen = [];

        foreach ($decoded['scopes'] as $scope) {
            if (! is_array($scope)
                || array_keys($scope) !== ['id', 'source_start', 'source_end']
                || ! is_int($scope['id'])
                || ! array_key_exists($scope['id'], $bodies)
                || isset($seen[$scope['id']])) {
                throw new SimilarityProcessException(
                    'Similarity comparison provenance is invalid.'
                );
            }

            $id = $scope['id'];
            $seen[$id] = true;
            $body = $bodies[$id];

            if (! is_int($scope['source_start'])
                || ! is_int($scope['source_end'])
                || $scope['source_start'] < 0
                || $scope['source_end'] <= $scope['source_start']
                || $scope['source_end'] > mb_strlen($body)) {
                continue;
            }

            $scopes[$id] = [
                'text' => mb_substr(
                    $body,
                    $scope['source_start'],
                    $scope['source_end'] - $scope['source_start'],
                ),
                'start' => $scope['source_start'],
                'end' => $scope['source_end'],
            ];
        }

        return $scopes;
    }

    /** @return list<int> */
    public function detectUploadedContentChapters(string $uploadedContent, bool $requireChapterOne = false, ?ContentCheckerDeadline $deadline = null): array
    {
        $decoded = $this->execute([
            'scope_text' => $uploadedContent,
            'require_chapter_one' => $requireChapterOne,
        ], false, 'scope_diagnostic', $deadline);
        if (array_keys($decoded) !== ['status', 'chapters', 'scope_characters']
            || $decoded['status'] !== 'valid'
            || ! is_array($decoded['chapters'])
            || ! is_int($decoded['scope_characters'])
            || $decoded['scope_characters'] < 1) {
            throw new SimilarityProcessException('Similarity worker scope response is invalid.');
        }
        foreach ($decoded['chapters'] as $chapter) {
            if (! is_int($chapter) || $chapter < 1 || $chapter > 10) {
                throw new SimilarityProcessException('Similarity worker scope response is invalid.');
            }
        }

        return array_values(array_unique($decoded['chapters']));
    }

    /**
     * @param  list<string>  $uploadedContents
     * @return list<list<int>>
     */
    public function detectUploadedContentChaptersBatch(array $uploadedContents, ?ContentCheckerDeadline $deadline = null): array
    {
        $decoded = $this->execute(['scope_texts' => array_map(
            fn (string $text): array => ['text' => $text, 'require_chapter_one' => false],
            $uploadedContents,
        )], false, 'scope_batch', $deadline);
        if (array_keys($decoded) !== ['results'] || ! is_array($decoded['results']) || count($decoded['results']) !== count($uploadedContents)) {
            throw new SimilarityProcessException('Similarity worker scope response is invalid.');
        }

        $chapters = [];
        foreach ($decoded['results'] as $result) {
            if (! is_array($result) || array_keys($result) !== ['status', 'chapters']
                || ! in_array($result['status'], ['valid', 'supporting'], true) || ! is_array($result['chapters'])
                || ($result['status'] === 'supporting' && $result['chapters'] !== [])) {
                throw new SimilarityProcessException('Similarity worker scope response is invalid.');
            }
            foreach ($result['chapters'] as $chapter) {
                if (! is_int($chapter) || $chapter < 1 || $chapter > 10) {
                    throw new SimilarityProcessException('Similarity worker scope response is invalid.');
                }
            }
            $chapters[] = array_values(array_unique($result['chapters']));
        }

        return $chapters;
    }

    /**
     * @param  Collection<int, ResearchDocument>  $candidates
     * @return array<int, array<string, mixed>>
     */
    private function runStandaloneContentQuery(string $sourceKey, string $source, Collection $candidates): array
    {
        $decoded = $this->execute([
            $sourceKey => $source,
            'candidates' => $candidates->map(fn (ResearchDocument $candidate): array => $this->queryRecord($candidate, false))->values()->all(),
        ]);
        $policy = $this->policy ?? app(SimilarityScorePolicy::class);

        return collect($this->validateQueryOutput($decoded, $candidates))
            ->map(function (array $result) use ($policy): array {
                $score = $result['content_similarity_score'] === null
                    ? null
                    : SimilarityScorePolicy::blendStandalone(
                        $result['content_similarity_score'],
                        $result['fasttext_support_score'],
                    );

                return $score === null ? $result + ['score_status' => 'content_unavailable'] : [
                    ...$result,
                    ...$policy->evaluateStandalone($score, false),
                    'title_similarity_score' => $score,
                    'content_similarity_score' => $score,
                    'score_status' => 'scored',
                ];
            })
            ->sortByDesc('content_similarity_score')
            ->values()
            ->all();
    }

    /**
     * Compare cached manuscript text only. The title is retained solely for the
     * worker record schema and never contributes to the returned score.
     *
     * @param  Collection<int, ResearchDocument>  $candidates
     * @return array<int, array<string, mixed>>
     */
    public function runContentQuery(ResearchDocument $source, Collection $candidates): array
    {
        $content = ($this->content ?? app(ManuscriptSimilarityContentService::class))->contentFor($source, $candidates);
        if ($content['source']['text'] === null) {
            throw new SimilarityUnavailableException('The selected manuscript has no cached text available.');
        }

        $decoded = $this->execute([
            'source' => $this->record($source, $content['source']['text']),
            'candidates' => $candidates->map(fn (ResearchDocument $candidate): array => $this->record(
                $candidate,
                $content['candidates'][(int) $candidate->id]['text'] ?? null,
            ))->all(),
        ]);

        return collect($this->validateOutput($decoded, $candidates))
            ->map(function (array $result) use ($content): array {
                $candidate = $content['candidates'][(int) $result['matched_research_id']];
                $score = $candidate === null ? null : $result['content_similarity_score'];
                $exact = $candidate !== null && $content['source']['text'] === $candidate['text'];
                if ($exact) {
                    $score = '1.000000000000';
                } elseif ($score === '1.000000000000') {
                    // Reserve 100% for an exact cached-text match.
                    $score = '0.999999999999';
                }

                $standalone = $score === null
                    ? []
                    : ($this->policy ?? app(SimilarityScorePolicy::class))->evaluateStandalone($score, false);

                return [
                    ...$result,
                    ...$standalone,
                    'title_similarity_score' => $score,
                    'content_similarity_score' => $score,
                    'score_status' => $score === null ? 'content_unavailable' : 'scored',
                ];
            })
            ->sortByDesc('content_similarity_score')
            ->values()
            ->all();
    }

    /** @param array<string, mixed> $payload
     * @return array<string, mixed>
     */
    private function execute(array $payload, bool $includeFastText = true, string $operation = 'similarity', ?ContentCheckerDeadline $deadline = null): array
    {
        $input = $this->encode($payload);
        $maximumOutputBytes = $operation === 'stage_b'
            ? (int) config('researchnav.similarity.content_stage_b_maximum_output_bytes')
            : (int) config('researchnav.similarity.maximum_output_bytes');
        $outputBytes = 0;
        $process = new Process(
            [
                (string) config('researchnav.similarity.python_binary'),
                (string) config('researchnav.similarity.cli_path'),
            ],
            null,
            $this->workerEnvironment($includeFastText),
            $input,
            $deadline?->limit((float) config('researchnav.similarity.timeout_seconds'))
                ?? (float) config('researchnav.similarity.timeout_seconds'),
        );

        try {
            $process->run(function (string $type, string $buffer) use (&$outputBytes, $maximumOutputBytes, $operation): void {
                $outputBytes += strlen($buffer);
                if ($outputBytes > $maximumOutputBytes) {
                    throw new SimilarityProcessException("Similarity worker exceeded its output limit [operation={$operation}; stream={$type}; cap={$maximumOutputBytes}; observed_at_least={$outputBytes}].");
                }
            });
        } catch (SimilarityProcessException $exception) {
            $process->stop();

            throw $exception;
        } catch (\Throwable $exception) {
            $process->stop();

            throw new SimilarityProcessException('Similarity worker failed to execute.', previous: $exception);
        }

        $decoded = $this->decode($process->getOutput(), $operation, $maximumOutputBytes);
        if (! $process->isSuccessful()) {
            $this->throwWorkerError($decoded);
        }

        return $decoded;
    }

    /** @param array<string, mixed> $payload
     * @return array<string, mixed>
     */
    private function executeUploadedContent(array $payload, string $operation, ?ContentCheckerDeadline $deadline = null): array
    {
        $url = rtrim((string) config('researchnav.similarity.persistent_worker_url'), '/');
        $token = (string) config('researchnav.similarity.persistent_worker_token');
        $expectedSha256 = strtolower((string) config('researchnav.similarity.persistent_worker_model_sha256'));

        if ($url === '' && $token === '') {
            return $this->execute($payload, false, $operation, $deadline);
        }

        if ($url === '' || $token === ''
            || preg_match('/\Ahttps?:\/\/(?:127\.0\.0\.1|localhost)(?::\d+)?\z/i', $url) !== 1) {
            throw new SimilarityProcessException(
                'Similarity worker configuration is invalid.'
            );
        }

        $client = Http::acceptJson()
            ->withToken($token)
            ->withoutRedirecting();

        try {
            $ready = $client
                ->timeout(
                    $deadline?->limit(
                        max(1, (int) config('researchnav.similarity.persistent_worker_startup_timeout_seconds')),
                        3.0,
                    ) ?? max(1, (int) config('researchnav.similarity.persistent_worker_startup_timeout_seconds'))
                )
                ->get($url.'/ready');

            $readiness = $ready->json();
        } catch (\Throwable $exception) {
            throw new SimilarityProcessException(
                'Similarity worker readiness could not be confirmed.',
                previous: $exception,
            );
        }

        if (! $ready->successful()
            || ! is_array($readiness)
            || ($readiness['status'] ?? null) !== 'ready'
            || ($readiness['fasttext_availability'] ?? null) !== 'available'
            || ($expectedSha256 !== '' && ! hash_equals(
                $expectedSha256,
                strtolower((string) ($readiness['model_sha256'] ?? '')),
            ))) {
            throw new SimilarityProcessException(
                'Similarity worker is not ready.'
            );
        }

        $input = $this->encode($payload);

        $configuredTimeout = max(
            1,
            (int) config('researchnav.similarity.persistent_worker_request_timeout_seconds'),
        );

        $requestTimeout = $deadline?->limit(
            $configuredTimeout,
            3.0,
        ) ?? $configuredTimeout;

        $responseAllowance = min(2.0, $requestTimeout * 0.2);
        $workerBudget = min(
            165000,
            (int) floor(($requestTimeout - $responseAllowance) * 1000),
        );

        if ($workerBudget < 1) {
            throw new SimilarityProcessException(
                'Insufficient Content Checker processing time.'
            );
        }

        try {
            $response = $client
                ->timeout($requestTimeout)
                ->withHeaders([
                    'X-Content-Checker-Budget-Milliseconds' => (string) $workerBudget,
                ])
                ->withBody($input, 'application/json')
                ->post($url.'/uploaded-content');
        } catch (\Throwable $exception) {
            throw new SimilarityProcessException(
                'Similarity worker request failed or timed out.',
                previous: $exception,
            );
        }

        $decoded = $response->json();

        if (! $response->successful()) {
            if (is_array($decoded)
                && ($decoded['error']['code'] ?? null) === 'WORKER_BUSY') {
                throw new SimilarityProcessException(
                    'Similarity worker is busy. Please try again later.'
                );
            }

            $this->throwWorkerError(
                is_array($decoded) ? $decoded : []
            );
        }

        if (! is_array($decoded)) {
            throw new SimilarityProcessException(
                'Similarity worker returned an invalid response.'
            );
        }

        if ($expectedSha256 !== '' && (
            ! is_string($decoded['model_sha256'] ?? null)
            || ! hash_equals(
                $expectedSha256,
                strtolower($decoded['model_sha256']),
            )
        )) {
            throw new SimilarityProcessException(
                'Similarity worker response model checksum mismatch.'
            );
        }

        $deadline?->checkpoint();

        unset($decoded['worker_pid'], $decoded['model_sha256']);

        return $decoded;
    }

    /** @return array{id: int, title: string, metadata: string}|array{id: int, title: string, metadata: string, content: string} */
    private function record(ResearchDocument $research, ?string $content = null): array
    {
        $record = ['id' => $research->id, 'title' => $research->title];

        return $content === null ? $record : $record + ['content' => $content];
    }

    /** @return array{id: int, title: string}|array{id: int, title: string, content: string} */
    private function queryRecord(ResearchDocument $research, bool $includeMetadata = true): array
    {
        $projection = $research->relationLoaded('manuscriptSearchDocument')
            ? $research->getRelation('manuscriptSearchDocument')
            : null;
        $content = ($this->content ?? app(ManuscriptSimilarityContentService::class))
            ->isTrustedReadyProjection($projection)
                ? $projection->body_text
                : null;

        if (! $includeMetadata) {
            return $this->record($research, $content);
        }

        $authors = $research->relationLoaded('authors')
            ? $research->getRelation('authors')->pluck('author_name')->filter()->implode(' ')
            : '';
        $record = [
            'id' => $research->id,
            'title' => $research->title,
            'metadata' => trim(implode(' ', array_filter([
                $research->abstract,
                $research->keywords,
                $authors,
            ]))),
        ];

        return $content === null ? $record : $record + ['content' => $content];
    }

    /** @param array<string, mixed> $value */
    private function encode(array $value): string
    {
        if ($this->rawInputBytes($value) > $this->maximumInputBytes()) {
            throw new PublicRepositorySimilarityCapacityException('Similarity input exceeded its transport limit.');
        }

        try {
            $encoded = json_encode($value, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE);
        } catch (JsonException $exception) {
            throw new SimilarityProcessException('Similarity input could not be encoded.', previous: $exception);
        }

        if (strlen($encoded) > $this->maximumInputBytes()) {
            throw new PublicRepositorySimilarityCapacityException('Similarity input exceeded its transport limit.');
        }

        return $encoded;
    }

    /** @param array<string, mixed> $value */
    private function rawInputBytes(array $value): int
    {
        $bytes = 0;
        $pending = [$value];
        while ($pending !== []) {
            $current = array_pop($pending);
            if (is_string($current)) {
                $bytes += strlen($current);
                if ($bytes > $this->maximumInputBytes()) {
                    return $bytes;
                }

                continue;
            }
            if (is_array($current)) {
                foreach ($current as $item) {
                    $pending[] = $item;
                }
            }
        }

        return $bytes;
    }

    /** @return array<string, mixed> */
    private function decode(string $output, string $operation = 'similarity', ?int $maximumOutputBytes = null): array
    {
        $maximumOutputBytes ??= (int) config('researchnav.similarity.maximum_output_bytes');
        if ($output === '' || strlen($output) > $maximumOutputBytes) {
            $observed = strlen($output);
            $empty = $output === '' ? 'yes' : 'no';
            throw new SimilarityProcessException("Similarity worker returned invalid output [operation={$operation}; cap={$maximumOutputBytes}; observed={$observed}; empty={$empty}].");
        }

        try {
            $decoded = json_decode($output, true, 512, JSON_THROW_ON_ERROR);
        } catch (JsonException $exception) {
            throw new SimilarityProcessException('Similarity worker returned invalid JSON.', previous: $exception);
        }

        if (! is_array($decoded)) {
            throw new SimilarityProcessException('Similarity worker returned an invalid response.');
        }

        return $decoded;
    }

    /** @param array<string, mixed> $output */
    private function throwWorkerError(array $output): never
    {
        $code = $output['error']['code'] ?? null;
        if (! is_string($code) || array_keys($output) !== ['error'] || ! is_array($output['error'])
            || array_keys($output['error']) !== ['code']) {
            throw new SimilarityProcessException('Similarity worker returned an unsuccessful status.');
        }

        if ($code === 'CHAPTER_ONE_NOT_FOUND' || $code === 'INVALID_UPLOAD_SCOPE') {
            throw new UploadedContentChapterOneNotFoundException;
        }
        if ($code === 'CHAPTER_ORDER_INVALID') {
            throw new UploadedContentChapterOrderException('chapter_order_invalid');
        }
        if ($code === 'CHAPTER_SCOPE_EMPTY') {
            throw new UploadedContentEmptyScopeException('chapter_scope_empty');
        }
        if ($code === 'CAPACITY_EXCEEDED') {
            throw new PublicRepositorySimilarityCapacityException('Public similarity capacity exceeded.');
        }

        throw new SimilarityProcessException('Similarity worker returned an unsuccessful status.');
    }

    /**
     * @param  array<string, mixed>  $output
     * @param  Collection<int, ResearchDocument>  $candidates
     * @return array<int, array<string, mixed>>
     */
    private function validateOutput(array $output, Collection $candidates): array
    {
        if (array_keys($output) !== ['results'] || ! is_array($output['results'])) {
            throw new SimilarityProcessException('Similarity worker response schema is invalid.');
        }

        $candidateIds = $candidates->pluck('id')->map(fn ($id): int => (int) $id)->all();
        if (count($output['results']) !== count($candidateIds)) {
            throw new SimilarityProcessException('Similarity worker did not return every candidate.');
        }

        $validated = [];
        foreach ($output['results'] as $result) {
            if (! is_array($result) || array_keys($result) !== [
                'matched_research_id', 'title_similarity_score', 'content_similarity_score',
                'fasttext_score', 'matched_terms', 'contextual_analysis',
            ]) {
                throw new SimilarityProcessException('Similarity worker result schema is invalid.');
            }
            if (! is_int($result['matched_research_id']) || ! in_array($result['matched_research_id'], $candidateIds, true)
                || isset($validated[$result['matched_research_id']])) {
                throw new SimilarityProcessException('Similarity worker returned an invalid candidate.');
            }
            if (! $this->validScore($result['title_similarity_score'])
                || ($result['fasttext_score'] !== null && ! $this->validScore($result['fasttext_score']))) {
                throw new SimilarityProcessException('Similarity worker returned an invalid score.');
            }
            if (($result['content_similarity_score'] !== null && ! $this->validScore($result['content_similarity_score']))
                || ! is_array($result['matched_terms']) || count($result['matched_terms']) > 32 || ! is_string($result['contextual_analysis'])
                || strlen($result['contextual_analysis']) > 1000) {
                throw new SimilarityProcessException('Similarity worker returned inconsistent document analysis.');
            }
            foreach ($result['matched_terms'] as $term) {
                if (! is_string($term) || strlen($term) > 100) {
                    throw new SimilarityProcessException('Similarity worker returned invalid matched terms.');
                }
            }
            $validated[$result['matched_research_id']] = $result;
        }

        return array_values($validated);
    }

    /**
     * @param  array<string, mixed>  $output
     * @param  Collection<int, ResearchDocument>  $candidates
     * @return array<int, array<string, mixed>>
     */
    private function validateQueryOutput(array $output, Collection $candidates): array
    {
        if (array_keys($output) !== ['results'] || ! is_array($output['results'])) {
            throw new SimilarityProcessException('Similarity worker response schema is invalid.');
        }

        $candidateIds = $candidates->pluck('id')->map(fn ($id): int => (int) $id)->all();
        if (count($output['results']) !== count($candidateIds)) {
            throw new SimilarityProcessException('Similarity worker did not return every candidate.');
        }

        $validated = [];
        foreach ($output['results'] as $result) {
            if (! is_array($result) || array_keys($result) !== [
                'matched_research_id', 'title_similarity_score', 'content_similarity_score',
                'matched_terms', 'fasttext_support_score',
            ]) {
                throw new SimilarityProcessException('Similarity worker result schema is invalid.');
            }
            if (! is_int($result['matched_research_id']) || ! in_array($result['matched_research_id'], $candidateIds, true)
                || isset($validated[$result['matched_research_id']])) {
                throw new SimilarityProcessException('Similarity worker returned an invalid candidate.');
            }
            if (! $this->validScore($result['title_similarity_score'])
                || ($result['content_similarity_score'] !== null && ! $this->validScore($result['content_similarity_score']))) {
                throw new SimilarityProcessException('Similarity worker returned an invalid query score.');
            }
            if (
                ($result['fasttext_support_score'] !== null && ! $this->validScore($result['fasttext_support_score']))
                || ! is_array($result['matched_terms']) || count($result['matched_terms']) > 32) {
                throw new SimilarityProcessException('Similarity worker returned an invalid query score.');
            }
            foreach ($result['matched_terms'] as $term) {
                if (! is_string($term) || strlen($term) > 100) {
                    throw new SimilarityProcessException('Similarity worker returned invalid matched terms.');
                }
            }
            $validated[$result['matched_research_id']] = $result;
        }

        return array_values($validated);
    }

    /**
     * Upload scoring emits only its positive, deterministic top-ten results.
     * Unlike query scoring, it intentionally does not echo every source input.
     *
     * @param  array<string, mixed>  $output
     * @param  Collection<int, ResearchDocument>  $candidates
     * @return array<int, array<string, mixed>>
     */
    private function validateUploadedContentOutput(array $output, Collection $candidates): array
    {
        if (array_keys($output) !== ['results'] || ! is_array($output['results']) || count($output['results']) > 10) {
            throw new SimilarityProcessException('Similarity worker response schema is invalid.');
        }

        $candidateIds = $candidates->pluck('id')->map(fn ($id): int => (int) $id)->all();
        $validated = [];
        foreach ($output['results'] as $result) {
            if (! is_array($result) || array_keys($result) !== [
                'matched_research_id', 'title_similarity_score', 'content_similarity_score',
                'matched_terms', 'fasttext_support_score', 'exact_content_match', 'content_checker_metadata',
            ]) {
                throw new SimilarityProcessException('Similarity worker result schema is invalid.');
            }
            if (! is_int($result['matched_research_id']) || ! in_array($result['matched_research_id'], $candidateIds, true)
                || isset($validated[$result['matched_research_id']])
                || $result['title_similarity_score'] !== '0.000000000000'
                || ($result['fasttext_support_score'] !== null && ! $this->validScore($result['fasttext_support_score']))
                || ! is_bool($result['exact_content_match'])
                || ! is_array($result['content_checker_metadata'])
                || ! $this->validScore($result['content_similarity_score'])
                || $result['content_similarity_score'] === '0.000000000000'
                || ! is_array($result['matched_terms']) || count($result['matched_terms']) > 32) {
                throw new SimilarityProcessException('Similarity worker returned an invalid upload result.');
            }
            foreach ($result['matched_terms'] as $term) {
                if (! is_string($term) || strlen($term) > 100) {
                    throw new SimilarityProcessException('Similarity worker returned invalid matched terms.');
                }
            }
            $metadata = $result['content_checker_metadata'];
            if (! isset($metadata['paragraph_matches']) || ! is_array($metadata['paragraph_matches'])) {
                throw new SimilarityProcessException('Similarity worker returned invalid paragraph evidence.');
            }
            $metadata['paragraph_matches'] = array_map(function (mixed $match): array {
                if (! is_array($match) || array_keys($match) !== range(0, 9)) {
                    throw new SimilarityProcessException('Similarity worker returned invalid paragraph evidence.');
                }

                return array_combine([
                    'source_paragraph_index', 'candidate_paragraph_index',
                    'source_start_offset', 'source_end_offset',
                    'candidate_start_offset', 'candidate_end_offset',
                    'lexical_score', 'semantic_score', 'combined_score', 'classification',
                ], $match);
            }, $metadata['paragraph_matches']);
            $result['content_checker_metadata'] = $metadata;
            $validated[$result['matched_research_id']] = $result;
        }

        return array_values($validated);
    }

    private function validScore(mixed $value): bool
    {
        return is_string($value) && preg_match('/\A(?:0\.\d{12}|1\.000000000000)\z/', $value) === 1;
    }

    /**
     * Official weighted overall scores rank first. Unavailable overalls rank
     * after them; title score resolves both unavailable rows and equal-overall
     * rows, followed by the stable candidate identifier.
     *
     * @param  array<string, mixed>  $left
     * @param  array<string, mixed>  $right
     */
    private function compareRankedResults(array $left, array $right): int
    {
        $leftOverall = $left['overall_similarity_score'];
        $rightOverall = $right['overall_similarity_score'];
        if ($leftOverall === null || $rightOverall === null) {
            if ($leftOverall !== $rightOverall) {
                return $leftOverall === null ? 1 : -1;
            }
        } elseif (($comparison = strcmp((string) $rightOverall, (string) $leftOverall)) !== 0) {
            return $comparison;
        }

        return strcmp((string) $right['title_similarity_score'], (string) $left['title_similarity_score'])
            ?: ((int) $left['matched_research_id'] <=> (int) $right['matched_research_id']);
    }

    /**
     * Pass only OS runtime variables needed to launch Python plus the model path.
     * All inherited keys are explicitly disabled because Symfony otherwise merges
     * the parent environment, which could disclose Laravel credentials to the worker.
     *
     * @return array<string, string|false>
     */
    private function workerEnvironment(bool $includeFastText = true): array
    {
        $inherited = array_merge(
            is_array(getenv()) ? getenv() : [],
            $_ENV,
            $_SERVER,
        );
        $environment = array_fill_keys(array_keys($inherited), false);

        // These are process-launch/runtime values, not application configuration.
        foreach (['PATH', 'PATHEXT', 'SystemRoot', 'ComSpec'] as $name) {
            foreach ($inherited as $key => $value) {
                if (strcasecmp((string) $key, $name) === 0 && is_scalar($value)) {
                    $environment[$name] = (string) $value;
                    break;
                }
            }
        }

        $environment['SIMILARITY_FASTTEXT_MODEL_PATH'] = $includeFastText ? (string) config('researchnav.similarity.fasttext_model_path') : '';
        $environment['SIMILARITY_MAXIMUM_CANDIDATES'] = (string) $this->maximumCandidates();
        $environment['SIMILARITY_MAXIMUM_INPUT_BYTES'] = (string) $this->maximumInputBytes();
        $environment['SIMILARITY_MAXIMUM_CONTENT_CHARACTERS'] = (string) $this->maximumContentCharacters();
        $calibration = config('researchnav.similarity.content_semantic_calibration');
        $environment['SIMILARITY_CONTENT_SEMANTIC_CALIBRATION'] = is_array($calibration)
            ? $this->encode($calibration)
            : '';
        // Scope provenance can contain Unicode from the original manuscript;
        // Windows' inherited console encoding is not a safe transport encoding.
        $environment['PYTHONUTF8'] = '1';

        return $environment;
    }

    private function maximumCandidates(): int
    {
        return min(1000, max(1, (int) config('researchnav.similarity.maximum_candidates')));
    }

    private function maximumInputBytes(): int
    {
        return min(512 * 1024 * 1024, max(1, (int) config('researchnav.similarity.maximum_input_bytes')));
    }

    private function maximumContentCharacters(): int
    {
        return min(2_000_000, max(1, (int) config('researchnav.manuscript_search.maximum_text_characters')));
    }
}
