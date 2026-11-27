<?php

namespace App\Http\Controllers;

use App\Http\Requests\PublicRepositorySimilarityRequest;
use App\Http\Resources\PublicRepositorySimilarityResource;
use App\Http\Resources\PublicResearchDocumentResource;
use App\Models\DocumentFile;
use App\Models\ResearchDocument;
use App\Policies\DocumentFilePolicy;
use App\Services\AuditService;
use App\Services\DomainAuthorization;
use App\Services\GroupedManuscriptArchiveBuilder;
use App\Services\GroupedManuscriptArchiveException;
use App\Services\PrivateDocumentFileResolver;
use App\Services\PublicManuscriptAvailability;
use App\Services\PublicRepositoryService;
use App\Services\PublicRepositorySimilarityCapacityException;
use App\Services\PublicRepositorySimilarityCatalogChangedException;
use App\Services\PublicRepositorySimilarityService;
use App\Services\SimilarityProcessException;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;

class PublicRepositoryController extends Controller
{
    public function index(Request $request, PublicRepositoryService $service)
    {
        $filters = $request->validate([
            'q' => ['nullable', 'string', 'max:200'],
            'author' => ['nullable', 'string', 'max:200'],
            'keywords' => ['nullable', 'string', 'max:200'],
            'institute' => ['nullable', 'string', 'max:255'],
            'sdg_ids' => ['nullable', 'array', 'max:17'],
            'sdg_ids.*' => ['integer', 'distinct', 'exists:sdgs,id'],
            'publication_year' => ['nullable', 'integer', 'between:1901,2155'],
            'year' => ['nullable', 'integer', 'between:1901,2155'],
            'year_from' => ['nullable', 'integer', 'between:1901,2155'],
            'year_to' => ['nullable', 'integer', 'between:1901,2155'],
            'sort' => ['nullable', 'string', 'in:relevance,newest,oldest,id_asc,id_desc'],
            'per_page' => ['nullable', 'integer', 'between:1,1000'],
        ]);
        if (isset($filters['year_from'], $filters['year_to']) && $filters['year_from'] > $filters['year_to']) {
            throw ValidationException::withMessages([
                'year_from' => ['The from year must not be later than the to year.'],
                'year_to' => ['The to year must not be earlier than the from year.'],
            ]);
        }

        return PublicResearchDocumentResource::collection($service->search($filters));
    }

    public function archivedIndex(Request $request, PublicRepositoryService $service)
    {
        $response = $this->index($request, $service)->response()->getData(true);

        return response()->json([...$response, 'filters' => ['years' => $service->years()]])
            ->header('Cache-Control', 'private, no-store');
    }

    public function show(ResearchDocument $researchDocument, PublicRepositoryService $service)
    {
        return new PublicResearchDocumentResource($service->find($researchDocument->id));
    }

    public function similarity(PublicRepositorySimilarityRequest $request, PublicRepositorySimilarityService $service)
    {
        try {
            $filters = $request->validated();
            if (isset($filters['year_from'], $filters['year_to']) && $filters['year_from'] > $filters['year_to']) {
                throw ValidationException::withMessages([
                    'year_from' => ['The from year must not be later than the to year.'],
                    'year_to' => ['The to year must not be earlier than the from year.'],
                ]);
            }

            return PublicRepositorySimilarityResource::collection($service->compare($filters));
        } catch (PublicRepositorySimilarityCapacityException) {
            return response()->json(['error' => 'SIMILARITY_CAPACITY_EXCEEDED'], 503);
        } catch (PublicRepositorySimilarityCatalogChangedException) {
            return response()->json(['error' => 'SIMILARITY_CATALOG_CHANGED'], 409);
        } catch (SimilarityProcessException) {
            return response()->json(['error' => 'SIMILARITY_PROCESS_FAILED'], 502);
        }
    }

    public function download(Request $request, ResearchDocument $researchDocument, PublicRepositoryService $service, PrivateDocumentFileResolver $files, PublicManuscriptAvailability $manuscripts, GroupedManuscriptArchiveBuilder $archives)
    {
        $actor = $request->attributes->get('current_user');
        abort_unless($actor !== null && DomainAuthorization::isActiveAccount($actor), 403);
        $research = $service->find($researchDocument->id);
        $groupedFiles = $manuscripts->availableFiles($research)
            ->filter(function (DocumentFile $file) use ($actor, $research): bool {
                $file->setRelation('researchDocument', $research);

                return (new DocumentFilePolicy)->view($actor, $file);
            })
            ->sortBy(fn ($file): string => sprintf('%010d:%s', $file->file_order ?? PHP_INT_MAX, $file->original_filename))
            ->values();
        abort_if($groupedFiles->isEmpty(), 404);
        $file = $groupedFiles->first();
        $file->setRelation('researchDocument', $research);
        abort_unless((new DocumentFilePolicy)->view($actor, $file), 403);

        if (! $request->has('file') && ! $request->boolean('all')) {
            return $this->fileChooser($research, $groupedFiles);
        }

        if ($request->boolean('all')) {
            try {
                $archive = $archives->build($research, $groupedFiles);
            } catch (GroupedManuscriptArchiveException) {
                return response()->json(['error' => 'MANUSCRIPT_ARCHIVE_UNAVAILABLE'], 503);
            }
            app(AuditService::class)->log($actor, 'CATALOG_DOCUMENT_DOWNLOADED', $file, 'Downloaded an archived catalog manuscript.', $request);
            try {
                return response()->download($archive->path, $archive->downloadName, [
                    'Cache-Control' => 'private, no-store',
                    'Content-Type' => 'application/zip',
                    'X-Content-Type-Options' => 'nosniff',
                ])->deleteFileAfterSend(true);
            } catch (\Throwable $exception) {
                $archive->cleanup();

                throw $exception;
            }
        }

        $selectedId = filter_var($request->query('file'), FILTER_VALIDATE_INT);
        $file = $selectedId === false ? null : $groupedFiles->firstWhere('id', $selectedId);
        abort_if($file === null, 404);
        $file->setRelation('researchDocument', $research);
        abort_unless((new DocumentFilePolicy)->view($actor, $file), 403);
        app(AuditService::class)->log($actor, 'CATALOG_DOCUMENT_DOWNLOADED', $file, 'Downloaded an archived catalog manuscript.', $request);

        $resolved = $files->resolve($research, $file);
        $disposition = strtolower((string) $file->file_extension) === 'pdf' ? 'inline' : 'attachment';
        $filename = str_replace(['"', "\r", "\n"], '_', $file->original_filename);

        return response()->stream(function () use ($files, $resolved): void {
            $handle = $files->open($resolved);
            try {
                fpassthru($handle);
            } finally {
                fclose($handle);
            }
        }, 200, [
            'Content-Type' => $file->mime_type,
            'Content-Disposition' => $disposition.'; filename="'.$filename.'"',
            'Cache-Control' => 'private, no-store',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    /** @param Collection<int, DocumentFile> $files */
    private function fileChooser(ResearchDocument $research, Collection $files)
    {
        $heading = htmlspecialchars($research->title, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
        $downloadUrl = htmlspecialchars(route('repository.download', ['researchDocument' => $research->id, 'all' => 1]), ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
        $links = $files->map(function ($file) use ($research): string {
            $url = htmlspecialchars(route('repository.download', ['researchDocument' => $research->id, 'file' => $file->id]), ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
            $name = htmlspecialchars($file->original_filename, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');

            return '<li><a href="'.$url.'">'.$name.'</a></li>';
        })->implode('');
        $html = '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'.$heading.'</title>'
            .'<style>body{font-family:system-ui,sans-serif;max-width:44rem;margin:4rem auto;padding:0 1.5rem;color:#17202a}h1{margin-bottom:.4rem}p{color:#52606d}ul{padding:0;list-style:none}li{margin:.75rem 0}a{display:block;padding:1rem;border:1px solid #ccd3da;border-radius:.5rem;color:#0645ad;text-decoration:none}a:hover,a:focus{border-color:#0645ad}.download{margin-top:2rem;background:#17202a;color:#fff;text-align:center}</style></head>'
            .'<body><main><h1>'.$heading.'</h1><p>Choose a PDF to open, or download the complete study as a ZIP archive.</p><ul>'.$links.'</ul><a class="download" href="'.$downloadUrl.'">Download all manuscripts (.zip)</a></main></body></html>';

        return response($html)->header('Cache-Control', 'private, no-store')->header('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'")->header('X-Content-Type-Options', 'nosniff');
    }
}
