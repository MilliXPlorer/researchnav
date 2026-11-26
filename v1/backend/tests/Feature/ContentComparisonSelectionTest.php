<?php

namespace Tests\Feature;

use App\Models\AuditLog;
use App\Models\DocumentFile;
use App\Models\ManuscriptSearchDocument;
use App\Models\ResearchDocument;
use App\Models\User;
use App\Models\UserRole;
use App\Services\ContentComparisonContextUnavailableException;
use App\Services\ManuscriptTextExtractionException;
use App\Services\ManuscriptTextExtractor;
use App\Services\UploadedContentComparisonContext;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Routing\Middleware\ThrottleRequests;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Mockery;
use ReflectionMethod;
use Tests\TestCase;

class ContentComparisonSelectionTest extends TestCase
{
    use RefreshDatabase;

    protected $seed = true;

    protected function setUp(): void
    {
        parent::setUp();
        config()->set('researchnav.similarity.python_binary', 'python');
        config()->set('researchnav.similarity.cli_path', app_path('Services/similarity/cli.py'));
        config()->set('researchnav.similarity.fasttext_model_path', '');
    }

    protected function tearDown(): void
    {
        File::deleteDirectory(storage_path('app/private/similarity-content-comparison'));
        Storage::disk('researchnav_private')->deleteDirectory('research');
        parent::tearDown();
    }

    public function test_upload_adds_a_private_context_and_selection_returns_only_the_selected_body(): void
    {
        $source = "CHAPTER 1\n😀 analytics platform predicts student performance using attendance assessment signals course engagement intervention planning outcomes.";
        $candidateText = "CHAPTER I\nAnalytics platform predicts student performance using attendance assessment signals course engagement intervention planning outcomes.";
        $candidate = $this->candidate($candidateText);
        $this->mockExtraction($source);
        $researcher = $this->researcher();

        $upload = $this->as($researcher)->post('/api/similarity/content-upload', ['file' => $this->pdf()], $this->origin());

        $upload->assertOk()
            ->assertHeader('Cache-Control')
            ->assertJsonPath('comparison.default_candidate_id', $candidate->id)
            ->assertJsonPath('data.0.id', $candidate->id)
            ->assertJsonPath('data.0.comparison_availability.available', true)
            ->assertJsonPath('data.0.comparison_availability.reason', null)
            ->assertDontSee($candidateText);
        $this->assertStringContainsString('private', $upload->headers->get('Cache-Control'));
        $this->assertStringContainsString('no-store', $upload->headers->get('Cache-Control'));
        $comparison = $upload->json('comparison.id');
        $token = $upload->json('data.0.comparison.selection_token');
        $this->assertIsString($comparison);
        $this->assertMatchesRegularExpression('/\A[A-Za-z0-9_-]{43}\z/', $token);
        $this->assertSame(1, $upload->json('data.0.comparison.rank'));

        $researchCount = ResearchDocument::query()->count();
        $projectionCount = ManuscriptSearchDocument::query()->count();
        $response = $this->as($researcher)->postJson("/api/similarity/content-comparisons/{$comparison}/selection", [
            'candidate_id' => $candidate->id,
            'selection_token' => $token,
            'selection_correlation' => 'e4b1febf-58ef-489b-b529-535fb16ad805',
        ], $this->origin());

        $response->assertOk()
            ->assertHeader('Cache-Control')
            ->assertJsonPath('selected_study.id', $candidate->id)
            ->assertJsonPath('selected_study.rank', 1)
            ->assertJsonPath('selected_candidate.id', $candidate->id)
            ->assertJsonPath('selected_candidate.title', $candidate->title)
            ->assertJsonPath('selected_candidate.publication_year', $candidate->publication_year)
            ->assertJsonPath('contract_version', 'content-comparison-selection.v1')
            ->assertJsonPath('offset_unit', 'utf16_code_unit')
            ->assertJsonPath('end_offset_exclusive', true)
            ->assertJsonPath('source_text', $source)
            ->assertJsonPath('candidate_text', $candidateText)
            ->assertJsonPath('selection_correlation', 'e4b1febf-58ef-489b-b529-535fb16ad805');
        $response->assertJsonStructure(['selected_candidate' => ['id', 'title', 'publication_year', 'classification', 'overall_similarity_percentage']]);
        $this->assertStringContainsString('private', $response->headers->get('Cache-Control'));
        $this->assertStringContainsString('no-store', $response->headers->get('Cache-Control'));
        $this->assertNotEmpty($response->json('passages'));
        $this->assertSame($researchCount, ResearchDocument::query()->count());
        $this->assertSame($projectionCount, ManuscriptSearchDocument::query()->count());
        $audit = AuditLog::query()->sole();
        $this->assertSame('CATALOG_DOCUMENT_COMPARED', $audit->action);
        $this->assertSame((string) $candidate->id, $audit->entity_id);
        $this->assertSame('Compared an archived catalog manuscript.', $audit->description);
        $this->assertStringNotContainsString($source, (string) $audit->description);
        $this->assertStringNotContainsString($candidateText, (string) $audit->description);
        $this->assertStringNotContainsString($token, (string) $audit->description);

        $this->as($researcher)->postJson("/api/similarity/content-comparisons/{$comparison}/selection", [
            'candidate_id' => $candidate->id,
            'selection_token' => $token,
            'selection_correlation' => (string) Str::uuid(),
        ], $this->origin())->assertOk()
            ->assertJsonPath('source_text', $source)
            ->assertJsonPath('candidate_text', $candidateText);
    }

    public function test_selection_applies_the_bounded_similarity_memory_policy_before_loading_a_large_context(): void
    {
        $previousLimit = ini_get('memory_limit');
        $source = "CHAPTER 1\n".str_repeat('analytics platform predicts student performance using attendance assessment signals. ', 1500);
        $candidate = $this->candidate($source);
        $this->mockExtraction($source);
        $researcher = $this->researcher();

        try {
            $upload = $this->as($researcher)->post('/api/similarity/content-upload', ['file' => $this->pdf()], $this->origin());
            $upload->assertOk();
            config()->set('researchnav.similarity.php_memory_limit', '512M');
            ini_set('memory_limit', '128M');

            $this->as($researcher)->postJson('/api/similarity/content-comparisons/'.$upload->json('comparison.id').'/selection', [
                'candidate_id' => $candidate->id,
                'selection_token' => $upload->json('data.0.comparison.selection_token'),
                'selection_correlation' => 'e4b1febf-58ef-489b-b529-535fb16ad805',
            ], $this->origin())->assertOk();

            $this->assertSame('512M', ini_get('memory_limit'));
        } finally {
            $previousBytes = $this->memoryLimitBytes($previousLimit);
            if ($previousBytes < 0 || memory_get_usage(true) <= $previousBytes) {
                ini_set('memory_limit', $previousLimit);
            }
        }
    }

    public function test_one_invalid_candidate_scope_does_not_drop_other_ranked_comparisons(): void
    {
        $source = "CHAPTER 1\nShared analytics passage predicts student performance using attendance and assessment evidence.";
        $valid = $this->candidate("CHAPTER 1\nShared analytics passage predicts student performance using attendance and assessment evidence.");
        $invalid = $this->candidate('Archived text without a chapter heading but with shared analytics passage evidence.');
        $this->mockExtraction($source);
        $researcher = $this->researcher();

        $upload = $this->as($researcher)->post('/api/similarity/content-upload', ['file' => $this->pdf()], $this->origin());

        $upload->assertOk();
        $rows = collect($upload->json('data'));
        $validRow = $rows->firstWhere('id', $valid->id);
        $invalidRow = $rows->firstWhere('id', $invalid->id);
        $this->assertIsString($validRow['comparison']['selection_token'] ?? null);
        $this->assertIsString($invalidRow['comparison']['selection_token'] ?? null);
        $this->assertTrue($validRow['comparison_availability']['available']);
        $this->assertTrue($invalidRow['comparison_availability']['available']);

        $response = $this->as($researcher)->postJson('/api/similarity/content-comparisons/'.$upload->json('comparison.id').'/selection', [
            'candidate_id' => $valid->id,
            'selection_token' => $validRow['comparison']['selection_token'],
            'selection_correlation' => 'e4b1febf-58ef-489b-b529-535fb16ad805',
        ], $this->origin());

        $response->assertOk()
            ->assertJsonPath('selected_candidate.id', $valid->id)
            ->assertJsonPath('source_text', $source)
            ->assertJsonPath('candidate_text', "CHAPTER 1\nShared analytics passage predicts student performance using attendance and assessment evidence.");
        $this->assertNotEmpty($response->json('passages'));
    }

    public function test_switching_ranked_results_returns_each_selected_body_and_its_passages(): void
    {
        $source = "CHAPTER 1\nShared analytics passage predicts student performance from attendance evidence.\n\nDistinct survey passage measures communication concerns among enrolled students.";
        $exactBody = $source;
        $partialBody = "CHAPTER 1\nDistinct survey passage measures communication concerns among university students.";
        $exact = $this->candidate($exactBody);
        $partial = $this->candidate($partialBody);
        $this->mockExtraction($source);
        $researcher = $this->researcher();

        $upload = $this->as($researcher)->post('/api/similarity/content-upload', ['file' => $this->pdf()], $this->origin());
        $upload->assertOk();
        $rows = collect($upload->json('data'));
        $comparison = $upload->json('comparison.id');

        foreach ([[$exact, $exactBody], [$partial, $partialBody]] as [$candidate, $body]) {
            $row = $rows->firstWhere('id', $candidate->id);
            $this->assertTrue($row['comparison_availability']['available']);
            $this->assertNull($row['comparison_availability']['reason']);
            $response = $this->as($researcher)->postJson("/api/similarity/content-comparisons/{$comparison}/selection", [
                'candidate_id' => $candidate->id,
                'selection_token' => $row['comparison']['selection_token'],
                'selection_correlation' => (string) Str::uuid(),
            ], $this->origin());

            $response->assertOk()
                ->assertJsonPath('selected_candidate.id', $candidate->id)
                ->assertJsonPath('source_text', $source)
                ->assertJsonPath('candidate_text', $body);
            $this->assertNotEmpty($response->json('passages'));
        }
    }

    public function test_selection_rejects_another_users_context_tampered_tokens_and_stale_candidates(): void
    {
        $source = "CHAPTER 1\nanalytics platform predicts student performance using attendance assessment signals course engagement intervention planning outcomes.";
        $candidate = $this->candidate("CHAPTER 1\n{$source}");
        $this->mockExtraction($source);
        $owner = $this->researcher();
        $upload = $this->as($owner)->post('/api/similarity/content-upload', ['file' => $this->pdf()], $this->origin());
        $upload->assertOk();
        $comparison = $upload->json('comparison.id');
        $token = $upload->json('data.0.comparison.selection_token');
        $payload = [
            'candidate_id' => $candidate->id,
            'selection_token' => $token,
            'selection_correlation' => 'e4b1febf-58ef-489b-b529-535fb16ad805',
        ];

        $this->as($this->researcher())->postJson("/api/similarity/content-comparisons/{$comparison}/selection", $payload, $this->origin())
            ->assertStatus(410)->assertExactJson(['error' => 'CONTENT_COMPARISON_UNAVAILABLE']);

        $payload['selection_token'] = str_repeat('A', 43);
        $this->as($owner)->postJson("/api/similarity/content-comparisons/{$comparison}/selection", $payload, $this->origin())
            ->assertForbidden()->assertExactJson(['error' => 'CONTENT_COMPARISON_SELECTION_INVALID']);

        $candidate->update(['visibility' => 'private']);
        $payload['selection_token'] = $token;
        $this->as($owner)->postJson("/api/similarity/content-comparisons/{$comparison}/selection", $payload, $this->origin())
            ->assertConflict()->assertExactJson(['error' => 'CONTENT_COMPARISON_CATALOG_CHANGED']);
    }

    public function test_same_session_can_switch_ranked_comparisons_after_the_old_fifteen_minute_cutoff(): void
    {
        $source = "CHAPTER 1\nanalytics platform predicts student performance using attendance assessment signals course engagement intervention planning outcomes.";
        $first = $this->candidate($source);
        $second = $this->candidate($source."\nAdditional archived evidence remains available for review.");
        $this->mockExtraction($source);
        $user = $this->researcher();
        $upload = $this->as($user)->post('/api/similarity/content-upload', ['file' => $this->pdf()], $this->origin());
        $upload->assertOk();
        $rows = collect($upload->json('data'));

        $this->travel(16)->minutes();
        foreach ([$first, $second] as $candidate) {
            $row = $rows->firstWhere('id', $candidate->id);
            $this->as($user)->postJson('/api/similarity/content-comparisons/'.$upload->json('comparison.id').'/selection', [
                'candidate_id' => $candidate->id,
                'selection_token' => $row['comparison']['selection_token'],
                'selection_correlation' => (string) Str::uuid(),
            ], $this->origin())->assertOk()->assertJsonPath('selected_candidate.id', $candidate->id);
        }
        $this->travelBack();
    }

    public function test_same_account_in_another_session_cannot_access_the_comparison(): void
    {
        $source = "CHAPTER 1\nanalytics platform predicts student performance using attendance assessment signals course engagement intervention planning outcomes.";
        $candidate = $this->candidate($source);
        $this->mockExtraction($source);
        $user = $this->researcher();
        $upload = $this->as($user)->post('/api/similarity/content-upload', ['file' => $this->pdf()], $this->origin());
        $upload->assertOk();
        $payload = [
            'candidate_id' => $candidate->id,
            'selection_token' => $upload->json('data.0.comparison.selection_token'),
            'selection_correlation' => (string) Str::uuid(),
        ];

        $this->app['session']->driver()->invalidate();
        $this->app['session']->driver()->regenerate(true);
        $this->as($user)->postJson('/api/similarity/content-comparisons/'.$upload->json('comparison.id').'/selection', $payload, $this->origin())
            ->assertStatus(410)->assertExactJson(['error' => 'CONTENT_COMPARISON_UNAVAILABLE']);
    }

    public function test_clear_invalidates_only_the_active_session_comparison(): void
    {
        $source = "CHAPTER 1\nanalytics platform predicts student performance using attendance assessment signals course engagement intervention planning outcomes.";
        $candidate = $this->candidate($source);
        $this->mockExtraction($source);
        $user = $this->researcher();
        $upload = $this->as($user)->post('/api/similarity/content-upload', ['file' => $this->pdf()], $this->origin());
        $upload->assertOk();
        $comparison = $upload->json('comparison.id');

        $this->as($user)->deleteJson("/api/similarity/content-comparisons/{$comparison}", [], $this->origin())->assertNoContent();
        $this->as($user)->postJson("/api/similarity/content-comparisons/{$comparison}/selection", [
            'candidate_id' => $candidate->id,
            'selection_token' => $upload->json('data.0.comparison.selection_token'),
            'selection_correlation' => (string) Str::uuid(),
        ], $this->origin())->assertStatus(410);
    }

    public function test_successful_new_check_replaces_the_session_context_but_failed_upload_keeps_it(): void
    {
        $source = "CHAPTER 1\nanalytics platform predicts student performance using attendance assessment signals course engagement intervention planning outcomes.";
        $candidate = $this->candidate($source);
        $this->mockExtraction($source);
        $user = $this->researcher();
        $first = $this->as($user)->post('/api/similarity/content-upload', ['file' => $this->pdf()], $this->origin());
        $first->assertOk();
        $firstId = $first->json('comparison.id');

        $extractor = Mockery::mock(ManuscriptTextExtractor::class);
        $extractor->shouldReceive('extractRaw')->once()->andThrow(new ManuscriptTextExtractionException('unreadable'));
        $this->app->instance(ManuscriptTextExtractor::class, $extractor);
        $this->as($user)->post('/api/similarity/content-upload', ['file' => $this->pdf()], $this->origin())->assertUnprocessable();
        $this->as($user)->postJson("/api/similarity/content-comparisons/{$firstId}/selection", [
            'candidate_id' => $candidate->id,
            'selection_token' => $first->json('data.0.comparison.selection_token'),
            'selection_correlation' => (string) Str::uuid(),
        ], $this->origin())->assertOk();

        $this->withoutMiddleware(ThrottleRequests::class);
        $this->mockExtraction($source);
        $second = $this->as($user)->post('/api/similarity/content-upload', ['file' => $this->pdf()], $this->origin());
        $second->assertOk();
        $this->assertNotSame($firstId, $second->json('comparison.id'));
        $this->as($user)->postJson("/api/similarity/content-comparisons/{$firstId}/selection", [
            'candidate_id' => $candidate->id,
            'selection_token' => $first->json('data.0.comparison.selection_token'),
            'selection_correlation' => (string) Str::uuid(),
        ], $this->origin())->assertStatus(410);
    }

    public function test_logout_invalidates_the_current_session_comparison(): void
    {
        $source = "CHAPTER 1\nanalytics platform predicts student performance using attendance assessment signals course engagement intervention planning outcomes.";
        $this->candidate($source);
        $this->mockExtraction($source);
        $user = $this->researcher();
        $upload = $this->as($user)->post('/api/similarity/content-upload', ['file' => $this->pdf()], $this->origin());
        $upload->assertOk();
        $contexts = app(UploadedContentComparisonContext::class);
        $path = (new ReflectionMethod($contexts, 'contextPath'))->invoke($contexts, $user, $upload->json('comparison.id'));
        $this->assertTrue(File::isFile($path));

        $this->as($user)->postJson('/api/auth/logout', [], $this->origin())->assertNoContent();
        $this->assertFalse(File::exists($path));
    }

    public function test_selection_rejects_a_scoring_provenance_digest_mismatch(): void
    {
        $source = "CHAPTER 1\nanalytics platform predicts student performance using attendance assessment signals course engagement intervention planning outcomes.";
        $candidate = $this->candidate($source);
        $this->mockExtraction($source);
        $user = $this->researcher();
        $upload = $this->as($user)->post('/api/similarity/content-upload', ['file' => $this->pdf()], $this->origin());
        $upload->assertOk();
        $comparison = $upload->json('comparison.id');
        $contexts = app(UploadedContentComparisonContext::class);
        $path = (new ReflectionMethod($contexts, 'contextPath'))->invoke($contexts, $user, $comparison);
        $payload = json_decode(Crypt::decryptString(File::get($path)), true, 512, JSON_THROW_ON_ERROR);
        $payload['candidates'][(string) $candidate->id]['candidate_scope'] = 'CHAPTER 1'."\n".'altered evidence';
        File::put($path, Crypt::encryptString(json_encode($payload, JSON_THROW_ON_ERROR)), true);

        $this->as($user)->postJson("/api/similarity/content-comparisons/{$comparison}/selection", [
            'candidate_id' => $candidate->id,
            'selection_token' => $upload->json('data.0.comparison.selection_token'),
            'selection_correlation' => 'e4b1febf-58ef-489b-b529-535fb16ad805',
        ], $this->origin())->assertStatus(503)->assertExactJson(['error' => 'CONTENT_COMPARISON_UNAVAILABLE']);
    }

    public function test_selection_reports_capacity_without_leaking_content(): void
    {
        config()->set('researchnav.similarity.comparison_maximum_characters', 1);
        $source = "CHAPTER 1\nanalytics platform predicts student performance using attendance assessment signals course engagement intervention planning outcomes.";
        $candidate = $this->candidate($source);
        $this->mockExtraction($source);
        $user = $this->researcher();
        $upload = $this->as($user)->post('/api/similarity/content-upload', ['file' => $this->pdf()], $this->origin());
        $upload->assertOk();
        $contexts = app(UploadedContentComparisonContext::class);
        $path = (new ReflectionMethod($contexts, 'contextPath'))->invoke($contexts, $user, $upload->json('comparison.id'));
        $payload = json_decode(Crypt::decryptString(File::get($path)), true, 512, JSON_THROW_ON_ERROR);
        $payload['candidates'][(string) $candidate->id]['paragraph_matches'] = [];
        File::put($path, Crypt::encryptString(json_encode($payload, JSON_THROW_ON_ERROR)), true);

        $this->as($user)->postJson('/api/similarity/content-comparisons/'.$upload->json('comparison.id').'/selection', [
            'candidate_id' => $candidate->id,
            'selection_token' => $upload->json('data.0.comparison.selection_token'),
            'selection_correlation' => 'e4b1febf-58ef-489b-b529-535fb16ad805',
        ], $this->origin())->assertStatus(503)->assertExactJson(['error' => 'CONTENT_COMPARISON_CAPACITY_EXCEEDED']);
    }

    public function test_selection_rejects_a_current_manuscript_that_is_no_longer_available(): void
    {
        $source = "CHAPTER 1\nanalytics platform predicts student performance using attendance assessment signals course engagement intervention planning outcomes.";
        $candidate = $this->candidate($source);
        $this->mockExtraction($source);
        $user = $this->researcher();
        $upload = $this->as($user)->post('/api/similarity/content-upload', ['file' => $this->pdf()], $this->origin());
        $upload->assertOk();
        Storage::disk('researchnav_private')->delete('research/'.$candidate->id.'/candidate.pdf');

        $this->as($user)->postJson('/api/similarity/content-comparisons/'.$upload->json('comparison.id').'/selection', [
            'candidate_id' => $candidate->id,
            'selection_token' => $upload->json('data.0.comparison.selection_token'),
            'selection_correlation' => 'e4b1febf-58ef-489b-b529-535fb16ad805',
        ], $this->origin())->assertNotFound()->assertExactJson(['error' => 'CONTENT_COMPARISON_MANUSCRIPT_UNAVAILABLE']);
    }

    public function test_context_creation_failure_keeps_the_successful_scores(): void
    {
        $source = "CHAPTER 1\nanalytics platform predicts student performance using attendance assessment signals course engagement intervention planning outcomes.";
        $candidate = $this->candidate($source);
        $this->mockExtraction($source);
        $contexts = $this->mock(UploadedContentComparisonContext::class);
        $contexts->shouldReceive('sessionBinding')->once()->andReturn('test-session-binding');
        $contexts->shouldReceive('create')->once()->andThrow(new ContentComparisonContextUnavailableException);

        $this->as($this->researcher())->post('/api/similarity/content-upload', ['file' => $this->pdf()], $this->origin())
            ->assertOk()
            ->assertJsonPath('data.0.id', $candidate->id)
            ->assertJsonPath('data.0.score_status', 'scored')
            ->assertJsonPath('data.0.comparison_availability.available', false)
            ->assertJsonPath('data.0.comparison_availability.reason', 'context_unavailable')
            ->assertJsonPath('comparison', null)
            ->assertJsonMissingPath('data.0.comparison');
    }

    public function test_selection_enforces_authentication_role_account_origin_and_unknown_field_validation(): void
    {
        $id = 'e4b1febf-58ef-489b-b529-535fb16ad805';
        $payload = ['candidate_id' => 1, 'selection_token' => str_repeat('A', 43), 'selection_correlation' => $id];
        $this->postJson("/api/similarity/content-comparisons/{$id}/selection", $payload, $this->origin())
            ->assertUnauthorized();
        $this->as(User::factory()->create(['role' => 'researcher', 'access_status' => 'blocked']))
            ->postJson("/api/similarity/content-comparisons/{$id}/selection", $payload, $this->origin())
            ->assertForbidden();
        $this->as(User::factory()->create(['role' => 'panel', 'access_status' => 'active']))
            ->postJson("/api/similarity/content-comparisons/{$id}/selection", $payload, $this->origin())
            ->assertForbidden();
        $this->as($this->researcher())->postJson("/api/similarity/content-comparisons/{$id}/selection", [...$payload, 'unexpected' => true], $this->origin())
            ->assertUnprocessable()->assertJsonValidationErrors('unexpected');
        $this->as($this->researcher())->postJson("/api/similarity/content-comparisons/{$id}/selection", $payload, ['Origin' => 'https://invalid.example'])
            ->assertForbidden();
    }

    private function candidate(string $body): ResearchDocument
    {
        $candidate = ResearchDocument::factory()->create([
            'submitted_by' => User::factory()->create()->id,
            'submission_status' => 'archived',
            'archive_status' => 'archived',
            'visibility' => 'public',
        ]);
        $path = 'research/'.$candidate->id.'/candidate.pdf';
        $fileContents = "%PDF-1.4\n1 0 obj\n";
        Storage::disk('researchnav_private')->put($path, $fileContents);
        $file = DocumentFile::query()->create([
            'research_document_id' => $candidate->id,
            'uploaded_by' => $candidate->submitted_by,
            'uploaded_at' => now(),
            'original_filename' => 'candidate.pdf',
            'stored_filename' => 'candidate.pdf',
            'file_path' => $path,
            'file_extension' => 'pdf',
            'mime_type' => 'application/pdf',
            'file_size' => strlen($fileContents),
            'document_type' => 'final_manuscript',
            'version_number' => 1,
            'is_current' => true,
            'file_order' => 1,
            'content_sha256' => hash('sha256', $fileContents),
        ]);
        ManuscriptSearchDocument::query()->create([
            'research_document_id' => $candidate->id,
            'source_document_file_id' => $file->id,
            'source_kind' => 'final_manuscript',
            'source_extension' => 'pdf',
            'body_text' => $body,
            'body_text_bytes' => strlen($body),
            'body_text_chars' => mb_strlen($body),
            'extraction_status' => 'ready',
            'source_sha256' => hash('sha256', $fileContents),
            'source_size_bytes' => strlen($fileContents),
            'source_file_updated_at' => $file->updated_at,
            'extractor_version' => config('researchnav.manuscript_search.extractor_version'),
        ]);

        return $candidate;
    }

    private function mockExtraction(string $source): void
    {
        $extractor = Mockery::mock(ManuscriptTextExtractor::class);
        $extractor->shouldReceive('extractRaw')->once()->andReturn($source);
        $this->app->instance(ManuscriptTextExtractor::class, $extractor);
    }

    private function researcher(): User
    {
        UserRole::query()->where('slug', UserRole::RESEARCHER)->update(['is_active' => true]);

        return User::factory()->create(['role' => 'researcher', 'access_status' => 'active']);
    }

    private function pdf(): UploadedFile
    {
        return UploadedFile::fake()->createWithContent('manuscript.pdf', "%PDF-1.4\n1 0 obj\n");
    }

    private function as(User $user): static
    {
        return $this->withSession(['user_id' => $user->id]);
    }

    /** @return array<string, string> */
    private function origin(): array
    {
        return ['Origin' => config('researchnav.allowed_origins.0')];
    }

    private function memoryLimitBytes(string|false $limit): int
    {
        if (! is_string($limit) || $limit === '-1') {
            return -1;
        }

        return (int) $limit * match (strtolower(substr($limit, -1))) {
            'g' => 1024 ** 3,
            'm' => 1024 ** 2,
            'k' => 1024,
            default => 1,
        };
    }
}
