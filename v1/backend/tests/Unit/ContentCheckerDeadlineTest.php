<?php

namespace Tests\Unit;

use App\Services\ContentCheckerDeadline;
use App\Services\SimilarityProcessException;
use PHPUnit\Framework\TestCase;

class ContentCheckerDeadlineTest extends TestCase
{
    public function test_remaining_budget_is_positive(): void
    {
        $deadline = new ContentCheckerDeadline(10);

        $this->assertGreaterThan(0, $deadline->remaining());
        $this->assertLessThanOrEqual(10, $deadline->remaining());
    }

    public function test_operation_timeout_is_capped(): void
    {
        $deadline = new ContentCheckerDeadline(10);

        $this->assertSame(2.0, $deadline->limit(2.0));
        $this->assertLessThanOrEqual(10.0, $deadline->limit(100.0));
    }

    public function test_reserved_time_is_excluded(): void
    {
        $deadline = new ContentCheckerDeadline(10);

        $this->assertLessThanOrEqual(7.0, $deadline->remaining(3.0));
    }

    public function test_insufficient_reserved_budget_is_rejected(): void
    {
        $deadline = new ContentCheckerDeadline(1);

        $this->expectException(SimilarityProcessException::class);

        $deadline->remaining(2.0);
    }

    public function test_expired_deadline_rejects_processing(): void
    {
        $deadline = new ContentCheckerDeadline(0.01);

        usleep(50000);

        $this->expectException(SimilarityProcessException::class);

        $deadline->checkpoint();
    }
}
