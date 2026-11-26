<?php

namespace App\Http\Controllers;

use App\Http\Requests\ContentComparisonSelectionRequest;
use App\Http\Requests\ContentUploadSimilarityRequest;
use App\Http\Requests\PublicRepositorySimilarityRequest;
use App\Http\Requests\RunSimilarityCheckRequest;
use App\Http\Resources\PublicRepositorySimilarityResource;
use App\Http\Resources\SimilarityResultResource;
use App\Models\ResearchDocument;
use App\Models\User;
use App\Policies\DocumentFilePolicy;
use App\Policies\ResearchDocumentPolicy;
use App\Services\AuditService;
use App\Services\ContentComparisonCapacityException;
use App\Services\ContentComparisonContextUnavailableException;
use App\Services\ContentUploadRuntimeDiagnostics;
use App\Services\PassageLocator;
use App\Services\PublicManuscriptAvailability;
use App\Services\PublicRepositorySimilarityCapacityException;
use App\Services\PublicRepositorySimilarityCatalogChangedException;
use App\Services\PublicRepositorySimilarityService;
use App\Services\SimilarityProcessException;
use App\Services\SimilarityService;
use App\Services\SimilarityUnavailableException;
use App\Services\UploadedContentChapterOneNotFoundException;
use App\Services\UploadedContentChapterOrderException;
use App\Services\UploadedContentComparisonContext;
use App\Services\UploadedContentEmptyScopeException;
use App\Services\UploadedContentInvalidScopeException;
use App\Services\UploadedContentSimilarityService;
use App\Services\UploadedContentUnreadableException;
use Illuminate\Http\Request;

class SimilarityController extends DomainController
{
    public function index(Request $request, ResearchDocument $researchDocument, SimilarityService $service)
    {
        $this->allowed((new ResearchDocumentPolicy)->viewInternal($this->actor($request), $researchDocument));

        return SimilarityResultResource::collection($service->relatedStudies($researchDocument));
    }

    public function check(RunSimilarityCheckRequest $request, ResearchDocument $researchDocument, SimilarityService $service)
    {
        $this->allowed((new ResearchDocumentPolicy)->viewInternal($this->actor($request), $researchDocument));

        try {
            return SimilarityResultResource::collection($service->check($this->actor($request), $researchDocument, $request))
                ->response()
                ->setStatusCode(201);
        } catch (PublicRepositorySimilarityCapacityException) {
            return response()->json(['error' => 'SIMILARITY_CAPACITY_EXCEEDED'], 503);
        } catch (SimilarityUnavailableException) {
            return response()->json(['error' => 'SIMILARITY_UNAVAILABLE'], 503);
        } catch (SimilarityProcessException) {
            return response()->json(['error' => 'SIMILARITY_PROCESS_FAILED'], 502);
        }
    }

    /**
     * Score a typed title or keywords from the search bar against the archived
     * repository, without requiring an existing research record.
     *
     * This is the pre-submission duplicate check: a researcher can validate a
     * proposed title before any document exists. Like the public endpoint it
     * writes nothing, so no similarity result, audit entry, or notification is
     * created, and only the archived catalog is compared.
     */
    public function query(
        PublicRepositorySimilarityRequest $request,
        PublicRepositorySimilarityService $service,
    ) {
        try {
            return PublicRepositorySimilarityResource::collection(
                $service->compareTitle($request->string('q')->toString())
            );
        } catch (PublicRepositorySimilarityCapacityException) {
            return response()->json(['error' => 'SIMILARITY_CAPACITY_EXCEEDED'], 503);
        } catch (PublicRepositorySimilarityCatalogChangedException) {
            return response()->json(['error' => 'SIMILARITY_CATALOG_CHANGED'], 409);
        } catch (SimilarityUnavailableException) {
            return response()->json(['error' => 'SIMILARITY_UNAVAILABLE'], 503);
        } catch (SimilarityProcessException) {
            return response()->json(['error' => 'SIMILARITY_PROCESS_FAILED'], 502);
        }
    }

    public function contentQuery(PublicRepositorySimilarityRequest $request, PublicRepositorySimilarityService $service)
    {
        try {
            return PublicRepositorySimilarityResource::collection(
                $service->compareContent($request->string('q')->toString())
            );
        } catch (PublicRepositorySimilarityCapacityException) {
            return response()->json(['error' => 'SIMILARITY_CAPACITY_EXCEEDED'], 503);
        } catch (SimilarityUnavailableException) {
            return response()->json(['error' => 'SIMILARITY_UNAVAILABLE'], 503);
        } catch (SimilarityProcessException) {
            return response()->json(['error' => 'SIMILARITY_PROCESS_FAILED'], 502);
        }
    }

    public function contentUpload(
        ContentUploadSimilarityRequest $request,
        UploadedContentSimilarityService $service,
        UploadedContentComparisonContext $contexts,
    ) {
        set_time_limit((int) config('researchnav.similarity.timeout_seconds') + 30);

        try {
            $uploads = $request->hasFile('files') ? $request->file('files') : [$request->file('file')];
            $result = $service->compare($uploads);

            $rows = PublicRepositorySimilarityResource::collection($result['matches'])->resolve($request);
            $actor = $this->actor($request);
            if (! $actor instanceof User) {
                return response()->json(['error' => 'AUTHENTICATION_REQUIRED'], 401);
            }
            // Comparison evidence is optional enhancement. It must never turn a
            // successful global score into an error merely because its temporary
            // encrypted context could not be created.
            try {
                $sessionBinding = $contexts->sessionBinding($request->session());
                $comparison = $contexts->create($actor, $sessionBinding, $result['extracted_text'], $result['matches'], $rows);
            } catch (ContentComparisonContextUnavailableException) {
                $comparison = null;
            }
            foreach ($rows as &$row) {
                if (! is_array($row)) {
                    continue;
                }
                $row['comparison_availability'] = [
                    'available' => false,
                    'reason' => $comparison === null ? 'context_unavailable' : 'evidence_unavailable',
                ];
            }
            unset($row);
            if ($comparison !== null) {
                $contexts->replace($comparison['id'], $actor, $sessionBinding, $request->session());
                foreach ($rows as $rank => &$row) {
                    if (! is_array($row)) {
                        continue;
                    }
                    $candidateId = (int) $row['id'];
                    $row['comparison'] = [
                        'id' => $comparison['id'],
                        'selection_token' => $comparison['selections'][$candidateId] ?? null,
                        'rank' => $rank + 1,
                    ];
                    if (is_string($row['comparison']['selection_token'])) {
                        $row['comparison_availability'] = ['available' => true, 'reason' => null];
                    }
                }
                unset($row);
            }

            return $this->privateResponse([
                'contract_version' => 'content-upload.v2',
                'data' => $rows,
                'file_name' => count($uploads) === 1 ? $uploads[0]->getClientOriginalName() : count($uploads).' PDF files',
                'file_diagnostics' => $result['diagnostics'],
                'extracted_text' => $result['extracted_text'],
                'comparison' => $comparison === null ? null : [
                    'id' => $comparison['id'],
                    'default_candidate_id' => $comparison['default_candidate_id'],
                ],
            ]);
        } catch (UploadedContentUnreadableException) {
            return response()->json(['error' => 'CONTENT_UPLOAD_PDF_TEXT_UNREADABLE'], 422);
        } catch (UploadedContentChapterOneNotFoundException) {
            return response()->json(['error' => 'CONTENT_UPLOAD_CHAPTER_ONE_NOT_FOUND'], 422);
        } catch (UploadedContentChapterOrderException) {
            return response()->json(['error' => 'CONTENT_UPLOAD_CHAPTER_ORDER_INVALID'], 422);
        } catch (UploadedContentEmptyScopeException) {
            return response()->json(['error' => 'CONTENT_UPLOAD_CHAPTER_SCOPE_EMPTY'], 422);
        } catch (UploadedContentInvalidScopeException) {
            return response()->json(['error' => 'CONTENT_UPLOAD_INVALID_SCOPE'], 422);
        } catch (PublicRepositorySimilarityCapacityException) {
            return response()->json(['error' => 'SIMILARITY_CAPACITY_EXCEEDED'], 503);
        } catch (PublicRepositorySimilarityCatalogChangedException) {
            return response()->json(['error' => 'SIMILARITY_CATALOG_CHANGED'], 409);
        } catch (SimilarityUnavailableException) {
            return response()->json(['error' => 'SIMILARITY_UNAVAILABLE'], 503);
        } catch (SimilarityProcessException $exception) {
            app(ContentUploadRuntimeDiagnostics::class)->record('similarity_processing', $exception);

            return response()->json(['error' => 'SIMILARITY_PROCESS_FAILED'], 502);
        }
    }

    public function selectContentComparison(
        ContentComparisonSelectionRequest $request,
        string $comparison,
        UploadedContentComparisonContext $contexts,
        PassageLocator $locator,
        PublicManuscriptAvailability $manuscripts,
        PublicRepositorySimilarityService $similarity,
    ) {
        set_time_limit(max(1, (int) config('researchnav.similarity.comparison_timeout_seconds')) + 5);
        $actor = $this->actor($request);
        if (! $actor instanceof User) {
            return $this->privateResponse(['error' => 'AUTHENTICATION_REQUIRED'], 401);
        }
        $similarity->configureMemoryLimit();
        $context = $contexts->get(
            $actor,
            $contexts->sessionBinding($request->session()),
            $contexts->activeId($request->session()),
            $comparison,
        );
        if ($context['state'] !== 'ready') {
            return $this->privateResponse(['error' => 'CONTENT_COMPARISON_UNAVAILABLE'], 410);
        }

        $payload = $context['payload'];
        $candidateId = (int) $request->integer('candidate_id');
        $selection = $payload['candidates'][(string) $candidateId] ?? null;
        if (! is_array($selection)
            || ! is_string($selection['token'] ?? null)
            || ! hash_equals($selection['token'], $request->string('selection_token')->toString())) {
            return $this->privateResponse(['error' => 'CONTENT_COMPARISON_SELECTION_INVALID'], 403);
        }

        try {
            $candidate = ResearchDocument::query()
                ->with(['authors', 'sdgs', 'files', 'manuscriptSearchDocument'])
                ->whereKey($candidateId)
                ->whereNull('deleted_at')
                ->whereIn('submission_status', ['approved', 'archived'])
                ->where('archive_status', 'archived')
                ->where('visibility', 'public')
                ->first();
            $projection = $candidate?->manuscriptSearchDocument;
            $catalogIsCurrent = $candidate instanceof ResearchDocument
                && isset($selection['snapshot'])
                && $contexts->snapshot($candidate) === $selection['snapshot'];
        } catch (\Throwable) {
            return $this->privateResponse(['error' => 'CONTENT_COMPARISON_UNAVAILABLE'], 503);
        }
        if (! $catalogIsCurrent) {
            return $this->privateResponse(['error' => 'CONTENT_COMPARISON_CATALOG_CHANGED'], 409);
        }

        $sourceText = $payload['source_text'] ?? null;
        // The encrypted context is the exact body passed to the scoring worker.
        // A currently stale projection may not reproduce it, even when its file
        // snapshot remains authorized and unchanged.
        $candidateText = $selection['candidate_body'] ?? null;
        if (! is_string($sourceText) || ! is_string($candidateText)
            || ! hash_equals((string) ($payload['source_body_sha256'] ?? ''), hash('sha256', $sourceText))
            || ! hash_equals((string) ($selection['candidate_body_sha256'] ?? ''), hash('sha256', $candidateText))
            || ! hash_equals((string) ($payload['source_scope_sha256'] ?? ''), hash('sha256', (string) ($payload['source_scope'] ?? '')))
            || ! hash_equals((string) ($selection['candidate_scope_sha256'] ?? ''), hash('sha256', (string) ($selection['candidate_scope'] ?? '')))
            || ! $this->validScopeRange($sourceText, $payload['source_scope_start'] ?? null, $payload['source_scope_end'] ?? null)
            || ! $this->validScopeRange($candidateText, $selection['candidate_scope_start'] ?? null, $selection['candidate_scope_end'] ?? null)) {
            return $this->privateResponse(['error' => 'CONTENT_COMPARISON_UNAVAILABLE'], 503);
        }
        $file = $manuscripts->availableFiles($candidate)->first();
        if ($file === null) {
            return $this->privateResponse(['error' => 'CONTENT_COMPARISON_MANUSCRIPT_UNAVAILABLE'], 404);
        }
        $file->setRelation('researchDocument', $candidate);
        if (! (new DocumentFilePolicy)->view($actor, $file)) {
            return $this->privateResponse(['error' => 'CONTENT_COMPARISON_MANUSCRIPT_UNAVAILABLE'], 403);
        }

        try {
            $passages = $locator->locateScoped(
                $sourceText,
                $candidateText,
                (int) $payload['source_scope_start'],
                (int) $payload['source_scope_end'],
                (int) $selection['candidate_scope_start'],
                (int) $selection['candidate_scope_end'],
            );
        } catch (ContentComparisonCapacityException) {
            return $this->privateResponse(['error' => 'CONTENT_COMPARISON_CAPACITY_EXCEEDED'], 503);
        } catch (ContentComparisonContextUnavailableException) {
            return $this->privateResponse(['error' => 'CONTENT_COMPARISON_UNAVAILABLE'], 503);
        }
        app(AuditService::class)->log($actor, 'CATALOG_DOCUMENT_COMPARED', $file, 'Compared an archived catalog manuscript.', $request);

        return $this->privateResponse([
            'contract_version' => 'content-comparison-selection.v1',
            'offset_unit' => 'utf16_code_unit',
            'end_offset_exclusive' => true,
            'comparison_id' => $comparison,
            'selection_correlation' => $request->string('selection_correlation')->toString(),
            'selected_source' => [
                'id' => $comparison,
                'type' => 'uploaded_content',
            ],
            'selected_study' => [
                'id' => $selection['study']['id'] ?? $candidateId,
                'rank' => $selection['rank'],
            ],
            'selected_candidate' => [
                'id' => $selection['study']['id'] ?? $candidateId,
                'title' => $selection['study']['title'] ?? null,
                'publication_year' => $selection['study']['publication_year'] ?? null,
                'classification' => $selection['study']['classification'] ?? null,
                'overall_similarity_percentage' => $selection['study']['overall_similarity_percentage'] ?? null,
                'rank' => $selection['rank'],
            ],
            'source_text' => $sourceText,
            'candidate_text' => $candidateText,
            'passages' => $passages,
        ]);
    }

    public function clearContentComparison(
        Request $request,
        string $comparison,
        UploadedContentComparisonContext $contexts,
    ) {
        $actor = $this->actor($request);
        if (! $actor instanceof User) {
            return $this->privateResponse(['error' => 'AUTHENTICATION_REQUIRED'], 401);
        }
        $contexts->clear($actor, $contexts->sessionBinding($request->session()), $request->session(), $comparison);

        return $this->privateResponse([], 204);
    }

    /** @param array<string, mixed> $data */
    private function privateResponse(array $data, int $status = 200)
    {
        return response()->json($data, $status)->header('Cache-Control', 'private, no-store, max-age=0');
    }

    /**
     * @return list<array<string, mixed>>
     */
    private function paragraphPassages(mixed $matches): array
    {
        if (! is_array($matches)) {
            return [];
        }

        return collect($matches)->filter(fn ($match): bool => is_array($match)
            && in_array($match['classification'] ?? null, ['exact', 'partial', 'semantic'], true)
            && is_int($match['source_start_offset'] ?? null)
            && is_int($match['source_end_offset'] ?? null)
            && is_int($match['candidate_start_offset'] ?? null)
            && is_int($match['candidate_end_offset'] ?? null)
            && $match['source_end_offset'] > $match['source_start_offset']
            && $match['candidate_end_offset'] > $match['candidate_start_offset'])
            ->sortBy(['source_start_offset', 'candidate_start_offset'])
            ->map(fn (array $match): array => [
                'type' => $match['classification'],
                'evidence_score' => (float) $match['combined_score'],
                'source' => ['start_offset' => $match['source_start_offset'], 'end_offset' => $match['source_end_offset']],
                'candidate' => ['start_offset' => $match['candidate_start_offset'], 'end_offset' => $match['candidate_end_offset']],
            ])->values()->all();
    }

    private function validScopeRange(string $text, mixed $start, mixed $end): bool
    {
        return is_int($start) && is_int($end) && $start >= 0 && $end > $start && $end <= mb_strlen($text);
    }
}
