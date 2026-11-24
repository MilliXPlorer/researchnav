<?php

namespace Tests\Feature;

use App\Models\AuditLog;
use App\Models\DocumentFile;
use App\Models\ManuscriptSearchDocument;
use App\Models\ResearchDocument;
use App\Models\User;
use App\Services\ContentComparisonContextUnavailableException;
use App\Services\ManuscriptTextExtractor;
use App\Services\UploadedContentComparisonContext;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Storage;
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

    public function test_selection_returns_a_sanitized_expiry_error_after_fifteen_minutes(): void
    {
        $source = "CHAPTER 1\nanalytics platform predicts student performance using attendance assessment signals course engagement intervention planning outcomes.";
        $candidate = $this->candidate("CHAPTER 1\nanalytics platform predicts student performance using attendance assessment signals course engagement intervention planning outcomes.");
        $this->mockExtraction($source);
        $user = $this->researcher();
        $upload = $this->as($user)->post('/api/similarity/content-upload', ['file' => $this->pdf()], $this->origin());
        $upload->assertOk();

        $this->travel(15)->minutes();
        $this->as($user)->postJson('/api/similarity/content-comparisons/'.$upload->json('comparison.id').'/selection', [
            'candidate_id' => $candidate->id,
            'selection_token' => $upload->json('data.0.comparison.selection_token'),
            'selection_correlation' => 'e4b1febf-58ef-489b-b529-535fb16ad805',
        ], $this->origin())->assertStatus(410)->assertExactJson(['error' => 'CONTENT_COMPARISON_UNAVAILABLE']);
        $this->travelBack();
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
        $this->mock(UploadedContentComparisonContext::class)
            ->shouldReceive('create')->once()->andThrow(new ContentComparisonContextUnavailableException);

        $this->as($this->researcher())->post('/api/similarity/content-upload', ['file' => $this->pdf()], $this->origin())
            ->assertOk()
            ->assertJsonPath('data.0.id', $candidate->id)
            ->assertJsonPath('data.0.score_status', 'scored')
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
        return ['Origin' => 'http://localhost:5173'];
    }
}
