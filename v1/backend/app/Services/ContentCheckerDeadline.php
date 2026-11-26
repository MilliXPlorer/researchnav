<?php

namespace App\Services;

final class ContentCheckerDeadline
{
    private readonly int $deadline;

    public function __construct(float $seconds)
    {
        $this->deadline = hrtime(true)
            + (int) (max(0.001, $seconds) * 1_000_000_000);
    }

    public function remaining(float $reserve = 0.0): float
    {
        $remaining = ($this->deadline - hrtime(true))
            / 1_000_000_000 - max(0.0, $reserve);

        if ($remaining <= 0.0) {
            throw new SimilarityProcessException(
                'Content Checker processing deadline exceeded.'
            );
        }

        return $remaining;
    }

    public function limit(
        float $maximum,
        float $reserve = 0.0,
    ): float {
        return min(
            max(0.001, $maximum),
            $this->remaining($reserve),
        );
    }

    public function checkpoint(): void
    {
        $this->remaining();
    }
}
