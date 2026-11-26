<?php

namespace Tests\Unit;

use App\Models\ManuscriptSearchDocument;
use App\Models\ResearchDocument;
use App\Services\ContentCheckerDeadline;
use App\Services\ManuscriptSearchProjectionService;
use App\Services\SimilarityProcessException;
use App\Services\SimilarityProcessRunner;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\Http;
use ReflectionMethod;
use Tests\TestCase;

class SimilarityProcessRunnerTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();

        config([
            'researchnav.similarity.persistent_worker_url' => 'http://127.0.0.1:18765',
            'researchnav.similarity.persistent_worker_token' => 'test-token',
            'researchnav.similarity.persistent_worker_model_sha256' => '',
            'researchnav.similarity.persistent_worker_startup_timeout_seconds' => 1,
            'researchnav.similarity.persistent_worker_request_timeout_seconds' => 1,
            'researchnav.similarity.maximum_input_bytes' => 1048576,
            'researchnav.similarity.python_binary' => PHP_BINARY,
            'researchnav.similarity.cli_path' => base_path('tests/Fixtures/similarity_worker.php'),
        ]);

        Http::preventStrayRequests();
    }

    private function executeUpload(): array
    {
        $runner = new SimilarityProcessRunner;

        $method = new ReflectionMethod(
            SimilarityProcessRunner::class,
            'executeUploadedContent'
        );

        return $method->invoke($runner, [
            'uploaded_content' => "CHAPTER 1\n\nResearch methodology.",
            'candidates' => [],
        ], 'stage_a');
    }

    private function readinessResponse(): array
    {
        return [
            'status' => 'ready',
            'fasttext_availability' => 'available',
        ];
    }

    public function test_successful_worker_response_is_returned(): void
    {
        Http::fake([
            'http://127.0.0.1:18765/ready' => Http::response($this->readinessResponse(), 200),

            'http://127.0.0.1:18765/uploaded-content' => Http::response([
                'results' => [],
                'worker_pid' => 123,
                'model_sha256' => 'test-model',
            ], 200),
        ]);

        $this->assertSame(
            ['results' => []],
            $this->executeUpload()
        );

        Http::assertSentCount(2);
    }

    public function test_busy_worker_does_not_trigger_cli_fallback(): void
    {
        Http::fake([
            'http://127.0.0.1:18765/ready' => Http::response($this->readinessResponse(), 200),

            'http://127.0.0.1:18765/uploaded-content' => Http::response([
                'error' => ['code' => 'WORKER_BUSY'],
            ], 503),
        ]);

        $this->expectException(SimilarityProcessException::class);
        $this->expectExceptionMessage('Similarity worker is busy.');

        $this->executeUpload();
    }

    public function test_post_timeout_does_not_trigger_cli_fallback(): void
    {
        Http::fake(function ($request) {
            if (str_ends_with($request->url(), '/ready')) {
                return Http::response(
                    $this->readinessResponse(),
                    200
                );
            }

            throw new ConnectionException(
                'Simulated worker POST timeout'
            );
        });

        $this->expectException(SimilarityProcessException::class);
        $this->expectExceptionMessage(
            'Similarity worker request failed or timed out.'
        );

        $this->executeUpload();
    }

    public function test_failed_readiness_does_not_trigger_cli_fallback(): void
    {
        Http::fake([
            'http://127.0.0.1:18765/ready' => Http::response(['status' => 'unavailable'], 503),
        ]);

        try {
            $this->executeUpload();

            $this->fail('Unavailable worker was accepted.');
        } catch (SimilarityProcessException $exception) {
            $this->assertSame(
                'Similarity worker is not ready.',
                $exception->getMessage()
            );
        }

        Http::assertSentCount(1);
    }

    public function test_invalid_worker_response_does_not_trigger_cli_fallback(): void
    {
        Http::fake([
            'http://127.0.0.1:18765/ready' => Http::response($this->readinessResponse(), 200),

            'http://127.0.0.1:18765/uploaded-content' => Http::response('invalid JSON', 200),
        ]);

        $this->expectException(SimilarityProcessException::class);
        $this->expectExceptionMessage(
            'Similarity worker returned an invalid response.'
        );

        $this->executeUpload();
    }

    public function test_unconfigured_worker_retains_cli_fallback(): void
    {
        config([
            'researchnav.similarity.persistent_worker_url' => '',
            'researchnav.similarity.persistent_worker_token' => '',
        ]);

        Http::fake();

        $this->assertSame(
            ['results' => []],
            $this->executeUpload()
        );

        Http::assertNothingSent();
    }

    public function test_worker_token_without_url_is_rejected(): void
    {
        config([
            'researchnav.similarity.persistent_worker_url' => '',
        ]);

        Http::fake();

        $this->expectException(SimilarityProcessException::class);
        $this->expectExceptionMessage(
            'Similarity worker configuration is invalid.'
        );

        try {
            $this->executeUpload();
        } finally {
            Http::assertNothingSent();
        }
    }

    public function test_worker_url_without_token_is_rejected(): void
    {
        config([
            'researchnav.similarity.persistent_worker_token' => '',
        ]);

        Http::fake();

        $this->expectException(SimilarityProcessException::class);
        $this->expectExceptionMessage(
            'Similarity worker configuration is invalid.'
        );

        try {
            $this->executeUpload();
        } finally {
            Http::assertNothingSent();
        }
    }

    public function test_non_loopback_worker_url_is_rejected(): void
    {
        config([
            'researchnav.similarity.persistent_worker_url' => 'https://example.invalid',
        ]);

        Http::fake();

        $this->expectException(SimilarityProcessException::class);
        $this->expectExceptionMessage(
            'Similarity worker configuration is invalid.'
        );

        try {
            $this->executeUpload();
        } finally {
            Http::assertNothingSent();
        }
    }

    public function test_worker_response_model_mismatch_is_rejected(): void
    {
        $expected = str_repeat('a', 64);

        config([
            'researchnav.similarity.persistent_worker_model_sha256' => $expected,
        ]);

        Http::fake([
            'http://127.0.0.1:18765/ready' => Http::response(array_merge(
                $this->readinessResponse(),
                ['model_sha256' => $expected]
            ), 200),

            'http://127.0.0.1:18765/uploaded-content' => Http::response([
                'results' => [],
                'worker_pid' => 123,
                'model_sha256' => str_repeat('b', 64),
            ], 200),
        ]);

        $this->expectException(SimilarityProcessException::class);
        $this->expectExceptionMessage(
            'Similarity worker response model checksum mismatch.'
        );

        $this->executeUpload();
    }

    public function test_worker_budget_respects_remaining_deadline(): void
    {
        config([
            'researchnav.similarity.persistent_worker_request_timeout_seconds' => 180,
        ]);

        Http::fake([
            'http://127.0.0.1:18765/ready' => Http::response($this->readinessResponse(), 200),
            'http://127.0.0.1:18765/uploaded-content' => Http::response(['results' => []], 200),
        ]);

        $runner = new SimilarityProcessRunner;
        $method = new ReflectionMethod(
            SimilarityProcessRunner::class,
            'executeUploadedContent'
        );

        $deadline = new ContentCheckerDeadline(15.0);

        $this->assertSame(['results' => []], $method->invoke(
            $runner,
            [
                'uploaded_content' => "CHAPTER 1\n\nResearch methodology.",
                'candidates' => [],
            ],
            'stage_a',
            $deadline,
        ));

        Http::assertSent(function ($request): bool {
            if (! str_ends_with($request->url(), '/uploaded-content')) {
                return false;
            }

            $values = $request->header('X-Content-Checker-Budget-Milliseconds');

            if (count($values) !== 1 || ! ctype_digit($values[0])) {
                return false;
            }

            $budget = (int) $values[0];

            return $budget > 0 && $budget <= 10000;
        });

        Http::assertSentCount(2);
    }

    public function test_readiness_redirect_is_rejected(): void
    {
        Http::fake([
            'http://127.0.0.1:18765/ready' => Http::response(
                '',
                302,
                ['Location' => 'https://example.invalid/ready']
            ),
        ]);

        try {
            $this->executeUpload();
            $this->fail('Worker readiness redirect was accepted.');
        } catch (SimilarityProcessException $exception) {
            $this->assertSame(
                'Similarity worker is not ready.',
                $exception->getMessage()
            );
        }

        Http::assertSentCount(1);
    }

    public function test_comparison_redirect_is_rejected(): void
    {
        Http::fake([
            'http://127.0.0.1:18765/ready' => Http::response($this->readinessResponse(), 200),
            'http://127.0.0.1:18765/uploaded-content' => Http::response(
                '',
                307,
                ['Location' => 'https://example.invalid/uploaded-content']
            ),
        ]);

        try {
            $this->executeUpload();
            $this->fail('Worker comparison redirect was accepted.');
        } catch (SimilarityProcessException $exception) {
            $this->assertSame(
                'Similarity worker returned an unsuccessful status.',
                $exception->getMessage()
            );
        }

        Http::assertSentCount(2);
    }

    private function provenanceResults(bool $failedCandidate = false, bool $failedSource = false): array
    {
        config([
            'researchnav.similarity.persistent_worker_url' => '',
            'researchnav.similarity.persistent_worker_token' => '',
            'researchnav.similarity.comparison_scope_failure_for_testing' => false,
            'researchnav.similarity.fasttext_model_path' => '',
            'researchnav.similarity.timeout_seconds' => 20,
            'researchnav.similarity.content_shortlist_size' => 20,
        ]);

        Http::fake();

        $projectionService = $this->mock(
            ManuscriptSearchProjectionService::class
        );

        $projectionService->shouldReceive('hasCurrentSourceHash')
            ->twice()
            ->andReturn(false);

        $projectionService->shouldNotReceive('currentCanonicalText');

        $bodies = [
            101 => $failedCandidate
                ? "TEST_SCOPE_PREFIX\nCHAPTER 1\nWORKER_SCOPE_FAILURE Candidate body."
                : "TEST_SCOPE_PREFIX\nCHAPTER 1\nFirst candidate body.",
            102 => "TEST_SCOPE_PREFIX\nCHAPTER 1\nHealthy candidate body.",
        ];

        $candidates = collect();

        foreach ($bodies as $id => $body) {
            $candidate = new ResearchDocument;
            $candidate->forceFill([
                'id' => $id,
                'title' => 'Test candidate '.$id,
            ]);

            $projection = new ManuscriptSearchDocument;
            $projection->forceFill(['body_text' => $body]);

            $candidate->setRelation('manuscriptSearchDocument', $projection);
            $candidate->setRelation('files', collect());

            $candidates->push($candidate);
        }

        $source = $failedSource
            ? "TEST_SCOPE_PREFIX\nCHAPTER 1\nWORKER_SCOPE_FAILURE Source body."
            : "TEST_SCOPE_PREFIX\nCHAPTER 1\nUploaded source body.";

        $results = (new SimilarityProcessRunner)->runUploadedContentQuery(
            $source,
            $candidates,
            [],
            new ContentCheckerDeadline(30.0),
        );

        Http::assertNothingSent();

        $this->assertCount(2, $results);
        $this->assertSame([101, 102], array_column($results, 'matched_research_id'));

        return $results;
    }

    public function test_provenance_successful_batch_retains_scoped_text(): void
    {
        $results = $this->provenanceResults();

        foreach ($results as $result) {
            $provenance = $result['comparison_provenance'];

            $this->assertSame(17, $provenance['source_scope_start']);
            $this->assertSame(17, $provenance['candidate_scope_start']);
            $this->assertStringNotContainsString(
                'TEST_SCOPE_PREFIX',
                $provenance['candidate_scope'],
            );
        }
    }

    public function test_provenance_recovers_healthy_candidates_after_batch_failure(): void
    {
        $results = $this->provenanceResults(failedCandidate: true);

        $failed = $results[0]['comparison_provenance'];
        $healthy = $results[1]['comparison_provenance'];

        $this->assertSame(17, $healthy['source_scope_start']);
        $this->assertSame(17, $healthy['candidate_scope_start']);

        $this->assertStringNotContainsString(
            'TEST_SCOPE_PREFIX',
            $healthy['candidate_scope'],
        );

        $this->assertSame(0, $failed['candidate_scope_start']);
        $this->assertSame(
            $failed['candidate_body'],
            $failed['candidate_scope'],
        );

        $this->assertSame(
            mb_strlen($failed['candidate_body']),
            $failed['candidate_scope_end'],
        );

        $this->assertSame(
            hash('sha256', $healthy['candidate_scope']),
            $healthy['candidate_scope_sha256'],
        );
    }

    public function test_provenance_source_failure_preserves_ranked_scores(): void
    {
        $results = $this->provenanceResults(failedSource: true);

        foreach ($results as $result) {
            $this->assertArrayNotHasKey('comparison_provenance', $result);
            $this->assertSame(
                '0.500000000000',
                $result['content_similarity_score'],
            );
        }
    }
}
