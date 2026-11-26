<?php

namespace Tests\Unit;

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
}
