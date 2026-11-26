<?php

namespace Tests\Unit;

use App\Models\ResearchDocument;
use App\Models\User;
use App\Services\UploadedContentComparisonContext;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\File;
use ReflectionMethod;
use Tests\TestCase;

class UploadedContentComparisonContextTest extends TestCase
{
    public function test_abandoned_context_is_physically_deleted_after_the_bounded_session_window(): void
    {
        config()->set('session.lifetime', 1);
        $context = app(UploadedContentComparisonContext::class);
        $user = $this->user(42);
        $candidate = new ResearchDocument;
        $candidate->id = 7;
        $candidate->setRelation('files', new Collection);
        $candidate->setRelation('authors', new Collection);
        $candidate->setRelation('sdgs', new Collection);
        $candidate->setRelation('manuscriptSearchDocument', null);
        $created = $context->create($user, 'session-a', 'CHAPTER 1 alpha beta gamma delta epsilon', [[
            'research' => $candidate,
            'comparison_provenance' => [
                'candidate_body_sha256' => hash('sha256', 'candidate'),
                'candidate_body' => 'candidate',
                'candidate_scope' => 'candidate',
                'candidate_scope_sha256' => hash('sha256', 'candidate'),
                'candidate_scope_start' => 0,
                'candidate_scope_end' => 9,
                'source_scope' => 'CHAPTER 1 alpha beta gamma delta epsilon',
                'source_scope_sha256' => hash('sha256', 'CHAPTER 1 alpha beta gamma delta epsilon'),
                'source_scope_start' => 0,
                'source_scope_end' => 40,
            ],
        ]], [['id' => 7]]);

        $this->assertNotNull($created);
        $path = (new ReflectionMethod($context, 'contextPath'))->invoke($context, $user, $created['id']);
        $this->assertTrue(File::isFile($path));
        $this->travel(3601)->seconds();
        File::put($path.'.tmp.in-progress', 'not a published context');
        $context->pruneExpired();
        $this->assertFalse(File::exists($path));
        $this->assertTrue(File::exists($path.'.tmp.in-progress'));
        $this->assertSame([], File::glob($path.'.tmp.*.context') ?: []);
        File::delete($path.'.tmp.in-progress');
        $this->travelBack();
    }

    public function test_zero_matches_do_not_create_a_context_or_retain_source_text(): void
    {
        $this->assertNull(app(UploadedContentComparisonContext::class)->create($this->user(42), 'session-a', 'private uploaded text', [], []));
    }

    private function user(int $id): User
    {
        $user = new User;
        $user->id = $id;

        return $user;
    }
}
