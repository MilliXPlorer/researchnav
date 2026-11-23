<?php

namespace App\Http\Controllers;

use App\Exceptions\ApiValidationException;
use App\Http\Requests\LibrarianCatalogIndexRequest;
use App\Models\MetadataReview;
use App\Http\Resources\DocumentFileResource;
use App\Models\DocumentFile;
use App\Models\ResearchDocument;
use App\Models\RetentionLog;
use App\Models\ReviewAssignment;
use App\Notifications\ResearchActivityNotification;
use App\Services\DefenseMonitoringAuthorization;
use App\Services\MetadataReviewService;
use App\Services\MonitoringService;
use App\Services\PrivateDocumentFileResolver;
use App\Services\RetentionLogService;
use App\Services\AuditService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;

class LibrarianController extends DomainController
{
    public function assigned(Request $request): JsonResponse
    {
        $actor = $this->actor($request);
        $documents = $this->assignedQuery($actor->id)->with(['authors', 'files' => fn ($query) => $query->orderByDesc('version_number')])->latest()->get();

        return response()->json(['data' => $documents->map(fn ($document) => ['research_document_id' => $document->id, 'title' => $document->title, 'researchers' => $document->authors->pluck('author_name')->all(), 'program' => $document->degree_program, 'academic_year' => $document->publication_year, 'research_stage' => $document->research_stage, 'submission_status' => $document->submission_status, 'latest_manuscript' => $document->files->first()?->original_filename, 'updated_at' => $document->updated_at?->toISOString()])]);
    }

    public function saveReferenceReview(Request $request, ResearchDocument $researchDocument, MonitoringService $activity): JsonResponse
    {
        $actor = $this->actor($request);
        $this->ensureAssigned($actor->id, $researchDocument);
        $input = $this->validated($request, ['document_file_id' => ['nullable', 'integer', 'exists:document_files,id'], 'review_type' => ['required', 'in:comment,revision_request,clearance'], 'remarks' => ['required', 'string', 'max:10000'], 'required_action' => ['nullable', 'string', 'max:10000']]);
        if (isset($input['document_file_id']) && ! $researchDocument->files()->whereKey($input['document_file_id'])->exists()) {
            abort(422, 'The file does not belong to this research.');
        }
        $status = $input['review_type'] === 'clearance' ? 'cleared' : ($input['review_type'] === 'revision_request' ? 'correction_required' : 'open');
        $review = DB::transaction(function () use ($actor, $researchDocument, $input, $status, $activity) {
            $id = DB::table('research_reviews')->insertGetId(['research_document_id' => $researchDocument->id, 'document_file_id' => $input['document_file_id'] ?? null, 'reviewer_id' => $actor->id, 'reviewer_role' => 'librarian', 'review_type' => $input['review_type'] === 'clearance' ? 'reference_clearance' : ($input['review_type'] === 'revision_request' ? 'reference_correction' : 'reference_comment'), 'remarks' => $input['remarks'], 'required_action' => $input['required_action'] ?? null, 'status' => $status, 'reviewed_at' => now(), 'created_at' => now(), 'updated_at' => now()]);
            $event = $input['review_type'] === 'clearance' ? 'REFERENCE_REVIEW_CLEARED' : ($input['review_type'] === 'revision_request' ? 'REFERENCE_CORRECTION_REQUESTED' : 'LIBRARIAN_COMMENT_ADDED');
            $activity->log($researchDocument, $event, $actor, $input['remarks'], null, $status, $status);
            $researchDocument->submitter?->notify(new ResearchActivityNotification($researchDocument, $event, 'Librarian reference review', $input['remarks'], '/research/'.$researchDocument->id));

            return DB::table('research_reviews')->find($id);
        });

        return response()->json(['data' => $review], 201);
    }

    public function reviewHistory(Request $request): JsonResponse
    {
        $actor = $this->actor($request);

        return response()->json(['data' => DB::table('research_reviews')->join('research_documents', 'research_documents.id', '=', 'research_reviews.research_document_id')->where('reviewer_id', $actor->id)->where('reviewer_role', 'librarian')->orderByDesc('reviewed_at')->get(['research_reviews.*', 'research_documents.title'])]);
    }

    public function monitoring(Request $request): JsonResponse
    {
        $ids = $this->assignedQuery($this->actor($request)->id)->pluck('id');

        return response()->json(['data' => DB::table('monitoring_entries')->join('research_documents', 'research_documents.id', '=', 'monitoring_entries.research_document_id')->whereIn('research_document_id', $ids)->orderByDesc('activity_date')->get(['monitoring_entries.*', 'research_documents.title'])]);
    }

    public function saveMonitoring(Request $request, ResearchDocument $researchDocument, MonitoringService $activity): JsonResponse
    {
        $actor = $this->actor($request);
        $this->ensureAssigned($actor->id, $researchDocument);
        $input = $this->validated($request, ['monitoring_stage' => ['required', 'in:before_proposal_defense,after_proposal_defense'], 'activity_date' => ['required', 'date'], 'activity' => ['required', 'string', 'max:10000'], 'remarks' => ['nullable', 'string', 'max:10000'], 'status' => ['required', 'in:pending,completed'], 'signature_status' => ['required', 'in:unsigned,signed']]);
        app(DefenseMonitoringAuthorization::class)->authorizeSection($actor, $researchDocument, $input['monitoring_stage']);
        DB::table('monitoring_entries')->updateOrInsert(['research_document_id' => $researchDocument->id, 'reviewer_id' => $actor->id, 'monitoring_stage' => $input['monitoring_stage'], 'designation' => 'Librarian'], ['reviewer_role' => 'librarian', 'activity_date' => $input['activity_date'], 'activity' => $input['activity'], 'remarks' => $input['remarks'] ?? null, 'status' => $input['status'], 'signature_status' => $input['signature_status'], 'created_at' => now(), 'updated_at' => now()]);
        $activity->log($researchDocument, 'LIBRARIAN_MONITORING_UPDATED', $actor, 'Librarian monitoring entry updated.', null, $input['status'], $input['status']);

        return response()->json(['data' => DB::table('monitoring_entries')->where('research_document_id', $researchDocument->id)->where('reviewer_id', $actor->id)->where('monitoring_stage', $input['monitoring_stage'])->first()]);
    }

    private function assignedQuery(string $userId)
    {
        $active = ReviewAssignment::column('is_active');

        return ResearchDocument::query()->whereHas('reviewAssignments', fn ($query) => $query->where(ReviewAssignment::column('reviewer_id'), $userId)->where(ReviewAssignment::column('review_role'), 'librarian')->when($active === 'status', fn ($q) => $q->whereIn($active, ['accepted', 'confirmed', 'active']), fn ($q) => $q->where($active, true)));
    }

    private function ensureAssigned(string $userId, ResearchDocument $research): void
    {
        if (! $this->assignedQuery($userId)->whereKey($research->id)->exists()) {
            abort(403, 'The Librarian is not assigned to this research.');
        }
    }

    public function archivingQueue(): JsonResponse
    {
        $documents = ResearchDocument::query()
            ->where('archive_status', '!=', 'archived')
            ->whereIn('submission_status', ['approved', 'archived'])
            ->orderByDesc('updated_at')
            ->get(['id', 'title', 'abstract', 'keywords', 'publication_year', 'submission_status', 'archive_status', 'visibility', 'updated_at'])
            ->map(fn (ResearchDocument $document) => [
                'research_document_id' => $document->id,
                'title' => $document->title,
                'submission_status' => $document->submission_status,
                'archive_status' => $document->archive_status,
                'visibility' => $document->visibility,
                'publication_year' => $document->publication_year,
                'metadata_completeness' => [
                    'title' => $document->title !== null && $document->title !== '',
                    'abstract' => $document->abstract !== null && $document->abstract !== '',
                    'keywords' => $document->keywords !== null && $document->keywords !== '',
                    'authors' => $document->authors()->exists(),
                ],
                'updated_at' => $document->updated_at?->toISOString(),
            ])
            ->values()
            ->all();

        return response()
            ->json(['data' => $documents, 'schema_version' => 1])
            ->header('Cache-Control', 'private, no-store');
    }

    public function repositoryCatalog(LibrarianCatalogIndexRequest $request): JsonResponse
    {
        $input = $request->validated();
        $baseQuery = ResearchDocument::query()->with('authors')
            ->whereIn('submission_status', ['approved', 'archived']);
        $years = (clone $baseQuery)
            ->whereNotNull('publication_year')
            ->distinct()
            ->orderByDesc('publication_year')
            ->pluck('publication_year')
            ->map(fn ($year) => (int) $year)
            ->values();
        $query = clone $baseQuery;

        if (($search = $input['search'] ?? null) !== null && $search !== '') {
            $normalizedSearch = trim((string) preg_replace('/\s+/u', ' ', $search));
            $term = '%'.$this->escapedLike($normalizedSearch).'%';
            $tokens = preg_split('/\s+/u', $normalizedSearch, -1, PREG_SPLIT_NO_EMPTY) ?: [];
            $query->where(function ($searchQuery) use ($term, $tokens) {
                $searchQuery->where('title', 'like', $term)
                    ->orWhereHas('authors', function ($authors) use ($tokens) {
                        foreach ($tokens as $token) {
                            $authors->where('author_name', 'like', '%'.$this->escapedLike($token).'%');
                        }
                    });
            });
        }
        if (($visibility = $input['visibility'] ?? null) !== null && $visibility !== '') {
            $query->where('visibility', $visibility);
        }
        if (($year = $input['year'] ?? null) !== null) {
            $query->where('publication_year', $year);
        }

        $sort = $input['sort'] ?? null;
        $direction = $input['direction'] ?? 'asc';
        if ($sort !== null) {
            $query->orderBy($sort, $direction);
        } else {
            $query->orderByDesc('updated_at');
        }
        $query->orderBy('id', $sort === null ? 'desc' : $direction);

        return response()
            ->json([
                'data' => $query->paginate((int) ($input['per_page'] ?? 10))->appends($request->query()),
                'filters' => ['years' => $years],
                'schema_version' => 1,
            ])
            ->header('Cache-Control', 'private, no-store');
    }

    public function repositoryFiles(ResearchDocument $researchDocument)
    {
        abort_unless(in_array($researchDocument->submission_status, ['approved', 'archived'], true), 404);

        return DocumentFileResource::collection(
            $researchDocument->files()->with('uploader')->orderBy('relative_path')->orderBy('file_order')->orderByDesc('uploaded_at')->get()
        );
    }

    public function previewRepositoryFile(Request $request, ResearchDocument $researchDocument, DocumentFile $documentFile, PrivateDocumentFileResolver $files)
    {
        $this->ensureCatalogFile($researchDocument, $documentFile);
        abort_unless($documentFile->mime_type === 'application/pdf', 404);
        app(AuditService::class)->log($this->actor($request), 'DOCUMENT_PREVIEWED', $documentFile, 'Librarian previewed a repository PDF.', $request);
        $resolved = $files->resolve($researchDocument, $documentFile);
        abort_unless($files->isPdf($resolved), 404);

        return response()->stream(function () use ($files, $resolved): void {
            $handle = $files->open($resolved);
            try {
                fpassthru($handle);
            } finally {
                fclose($handle);
            }
        }, 200, ['Content-Type' => 'application/pdf', 'Content-Disposition' => 'inline; filename="'.$documentFile->original_filename.'"', 'Cache-Control' => 'private, no-store', 'X-Content-Type-Options' => 'nosniff']);
    }

    public function downloadRepositoryFile(Request $request, ResearchDocument $researchDocument, DocumentFile $documentFile, PrivateDocumentFileResolver $files)
    {
        $this->ensureCatalogFile($researchDocument, $documentFile);
        app(AuditService::class)->log($this->actor($request), 'DOCUMENT_DOWNLOADED', $documentFile, 'Librarian downloaded a repository document.', $request);
        $resolved = $files->resolve($researchDocument, $documentFile);

        return response()->streamDownload(function () use ($files, $resolved): void {
            $handle = $files->open($resolved);
            try {
                fpassthru($handle);
            } finally {
                fclose($handle);
            }
        }, $documentFile->original_filename, ['Content-Type' => $documentFile->mime_type, 'Cache-Control' => 'private, no-store']);
    }

    private function ensureCatalogFile(ResearchDocument $researchDocument, DocumentFile $documentFile): void
    {
        abort_unless(in_array($researchDocument->submission_status, ['approved', 'archived'], true), 404);
        abort_unless($documentFile->research_document_id === $researchDocument->id, 404);
    }

    public function metadataStandards(MetadataReviewService $reviews): JsonResponse
    {
        return response()
            ->json(['data' => $reviews->standardsOverview(), 'schema_version' => 1])
            ->header('Cache-Control', 'private, no-store');
    }

    public function saveMetadataReview(Request $request, ResearchDocument $researchDocument, MetadataReviewService $reviews): JsonResponse
    {
        $input = $this->validated($request, [
            'title_complete' => ['nullable', 'boolean'],
            'abstract_complete' => ['nullable', 'boolean'],
            'authors_complete' => ['nullable', 'boolean'],
            'keywords_complete' => ['nullable', 'boolean'],
            'notes' => ['nullable', 'string', 'max:5000'],
            'review_status' => ['sometimes', 'string'],
        ]);
        if (isset($input['review_status'])) {
            MetadataReviewService::guardStatus($input['review_status']);
        }
        $review = $reviews->save($this->actor($request), $researchDocument, $input, $request);

        return response()->json(['data' => $this->payload($review)]);
    }

    public function retentionLogs(RetentionLogService $logs): JsonResponse
    {
        return response()
            ->json(['data' => $logs->list(), 'schema_version' => 1])
            ->header('Cache-Control', 'private, no-store');
    }

    public function recordRetentionLog(Request $request, RetentionLogService $logs): JsonResponse
    {
        $input = $this->validated($request, [
            'research_document_id' => ['nullable', 'integer', 'exists:research_documents,id'],
            'action' => ['required', 'string', 'max:100'],
            'remarks' => ['nullable', 'string', 'max:5000'],
        ]);
        if (! in_array($input['action'], RetentionLog::ACTIONS, true)) {
            return response()->json(['error' => 'INVALID_ACTION'], 422);
        }
        $log = $logs->record($this->actor($request), $input, $request);

        return response()->json(['data' => $this->logPayload($log)], 201);
    }

    private function payload(MetadataReview $review): array
    {
        return [
            'id' => $review->id,
            'research_document_id' => $review->research_document_id,
            'title_complete' => $review->title_complete,
            'abstract_complete' => $review->abstract_complete,
            'authors_complete' => $review->authors_complete,
            'keywords_complete' => $review->keywords_complete,
            'notes' => $review->notes,
            'review_status' => $review->review_status,
        ];
    }

    private function logPayload(RetentionLog $log): array
    {
        return [
            'id' => $log->id,
            'research_document_id' => $log->research_document_id,
            'title' => $log->researchDocument?->title,
            'action' => $log->action,
            'remarks' => $log->remarks,
            'activity_date' => $log->activity_date?->toISOString(),
        ];
    }

    private function escapedLike(string $value): string
    {
        return str_replace(['!', '%', '_'], ['!!', '!%', '!_'], $value);
    }

    /** @param array<string, array<int, string>> $rules @return array<string, string> */
    private function validated(Request $request, array $rules): array
    {
        $validator = Validator::make($request->json()->all(), $rules);
        if ($validator->fails()) {
            throw new ApiValidationException($validator->errors()->toArray());
        }

        return $validator->validated();
    }
}
