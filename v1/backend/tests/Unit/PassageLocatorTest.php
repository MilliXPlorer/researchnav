<?php

namespace Tests\Unit;

use App\Services\PassageLocator;
use Tests\TestCase;

class PassageLocatorTest extends TestCase
{
    public function test_it_returns_exact_original_utf16_ranges_without_overlaps(): void
    {
        $source = "CHAPTER 1\n😀 The Quick, brown fox jumps over the clever student performance model today.";
        $candidate = "CHAPTER I\nThe quick brown fox jumps over the clever student performance model today!";

        $passages = app(PassageLocator::class)->locate($source, $candidate);

        $this->assertNotEmpty($passages);
        $exact = collect($passages)->firstWhere('type', 'exact');
        $this->assertNotNull($exact);
        $this->assertSame('The Quick, brown fox jumps over the clever student performance model today', $this->utf16Slice($source, $exact['source']['start_offset'], $exact['source']['end_offset']));
        $this->assertSame('The quick brown fox jumps over the clever student performance model today', $this->utf16Slice($candidate, $exact['candidate']['start_offset'], $exact['candidate']['end_offset']));
        $this->assertSame(1.0, $exact['evidence_score']);
        $this->assertSame(2, $exact['source']['line_start']);
        $this->assertSame(1, $exact['source']['chapter']);

        foreach ($passages as $leftIndex => $left) {
            foreach (array_slice($passages, $leftIndex + 1) as $right) {
                $this->assertFalse($left['source']['start_offset'] < $right['source']['end_offset'] && $right['source']['start_offset'] < $left['source']['end_offset']);
                $this->assertFalse($left['candidate']['start_offset'] < $right['candidate']['end_offset'] && $right['candidate']['start_offset'] < $left['candidate']['end_offset']);
            }
        }
    }

    public function test_it_finds_defensible_partial_wording_without_common_word_only_matches(): void
    {
        $source = 'This educational analytics platform predicts student performance using attendance assessment signals course engagement and intervention planning outcomes.';
        $candidate = 'Our analytics framework predicts student outcomes using attendance measures signals course participation and intervention planning evidence.';

        $passages = app(PassageLocator::class)->locate($source, $candidate);

        $partial = collect($passages)->firstWhere('type', 'partial');
        $this->assertNotNull($partial);
        $this->assertGreaterThanOrEqual(0.55, $partial['evidence_score']);
        $this->assertStringContainsString('predicts student performance', $this->utf16Slice($source, $partial['source']['start_offset'], $partial['source']['end_offset']));

        $this->assertSame([], app(PassageLocator::class)->locate(
            'the and this is a the and this is a the and this',
            'the and this is a the and this is a the and this',
        ));
    }

    public function test_it_rejects_shared_structural_headings_and_generic_templates(): void
    {
        $source = "CHAPTER 1\nTHE PROBLEM AND ITS SCOPE\nBackground of the Study\nThis study aims to determine the following research questions.";
        $candidate = "CHAPTER 1\nTHE PROBLEM AND ITS SCOPE\nBackground of the Study\nThis study aims to determine the following research questions.";

        $this->assertSame([], app(PassageLocator::class)->locate($source, $candidate));
        $this->assertSame([], app(PassageLocator::class)->locate(
            'CHAPTER 1 study and research of data in analysis and unique',
            'CHAPTER 1 study or research by data on analysis and other',
        ));
    }

    public function test_it_coalesces_a_long_exact_match_into_one_maximal_passage(): void
    {
        $terms = array_map(fn (int $number): string => "evidence{$number}", range(1, 30));
        $source = 'Before '.implode(' ', $terms).' after.';
        $candidate = 'Elsewhere '.implode(' ', $terms).' elsewhere.';

        $passages = app(PassageLocator::class)->locate($source, $candidate);

        $this->assertCount(1, $passages);
        $this->assertSame('exact', $passages[0]['type']);
        $this->assertSame(implode(' ', $terms), $this->utf16Slice($source, $passages[0]['source']['start_offset'], $passages[0]['source']['end_offset']));
        $this->assertSame(implode(' ', $terms), $this->utf16Slice($candidate, $passages[0]['candidate']['start_offset'], $passages[0]['candidate']['end_offset']));
    }

    public function test_it_maps_chapter_scoped_evidence_back_to_full_utf16_offsets(): void
    {
        $source = "Cover 😀\nCHAPTER 1\nshared evidence words support reliable student outcome analysis\nREFERENCES\nIgnored";
        $candidate = "Title 😀\nCHAPTER I\nShared evidence words support reliable student outcome analysis\nAPPENDIX\nIgnored";
        $sourceStart = mb_strpos($source, 'CHAPTER 1');
        $candidateStart = mb_strpos($candidate, 'CHAPTER I');

        $passage = collect(app(PassageLocator::class)->locateScoped($source, $candidate, $sourceStart, mb_strpos($source, 'REFERENCES'), $candidateStart, mb_strpos($candidate, 'APPENDIX')))
            ->firstWhere('type', 'exact');

        $this->assertNotNull($passage);
        $this->assertStringStartsWith('shared evidence words support reliable student outcome analysis', $this->utf16Slice($source, $passage['source']['start_offset'], $passage['source']['end_offset']));
        $this->assertStringStartsWith('Shared evidence words support reliable student outcome analysis', $this->utf16Slice($candidate, $passage['candidate']['start_offset'], $passage['candidate']['end_offset']));
        $this->assertSame(3, $passage['source']['line_start']);
        $this->assertSame(1, $passage['source']['chapter']);
    }

    public function test_it_uses_explicit_multichapter_roman_scope_boundaries_with_utf16_prefixes(): void
    {
        $source = "Cover 😀\nCHAPTER I\nshared evidence words support reliable student outcome analysis\nCHAPTER II\ncontinued evidence is here\nREFERENCES\nignore";
        $candidate = "Title 😀\nKABANATA UNO\nShared evidence words support reliable student outcome analysis\nCHAPTER II\ncontinued evidence is here\nAPPENDIX\nignore";
        $sourceStart = mb_strpos($source, 'CHAPTER I');
        $candidateStart = mb_strpos($candidate, 'KABANATA UNO');

        $passage = collect(app(PassageLocator::class)->locateScoped(
            $source, $candidate, $sourceStart, mb_strpos($source, 'REFERENCES'), $candidateStart, mb_strpos($candidate, 'APPENDIX'),
        ))->firstWhere('type', 'exact');

        $this->assertNotNull($passage);
        $this->assertStringStartsWith('shared evidence words support reliable student outcome analysis', $this->utf16Slice($source, $passage['source']['start_offset'], $passage['source']['end_offset']));
        $this->assertStringStartsWith('Shared evidence words support reliable student outcome analysis', $this->utf16Slice($candidate, $passage['candidate']['start_offset'], $passage['candidate']['end_offset']));
        $this->assertSame(3, $passage['source']['line_start']);
        $this->assertSame(1, $passage['source']['chapter']);
    }

    public function test_repetitive_input_is_bounded(): void
    {
        config()->set('researchnav.similarity.comparison_maximum_tokens', 10000);
        $text = 'CHAPTER 1 '.str_repeat('evidence signal analysis outcome model ', 1500);
        $started = microtime(true);
        $passages = app(PassageLocator::class)->locate($text, $text);

        $this->assertLessThan(5, microtime(true) - $started);
        $this->assertLessThanOrEqual(20, count($passages));
    }

    private function utf16Slice(string $text, int $start, int $end): string
    {
        $utf16 = mb_convert_encoding($text, 'UTF-16LE', 'UTF-8');

        return mb_convert_encoding(substr($utf16, $start * 2, ($end - $start) * 2), 'UTF-8', 'UTF-16LE');
    }
}
