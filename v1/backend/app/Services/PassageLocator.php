<?php

namespace App\Services;

/**
 * Locates local evidence after (and independently from) global scoring. It
 * deliberately operates on original UTF-8 text and translates offsets to UTF-16
 * code units, the coordinate system used by JavaScript String#slice.
 */
class PassageLocator
{
    private const MAX_PASSAGES = 20;

    private const EXACT_MIN_TOKENS = 5;

    // A repeated five-token phrase must not turn exact matching into an
    // unbounded cross-product. The first positions are deterministic because
    // tokens are indexed in candidate source order.
    private const MAX_EXACT_CANDIDATES_PER_ANCHOR = 16;

    private const MAX_EXAMINED_WINDOWS = 5000;

    private const MAX_PROPOSALS = 500;

    /** @var array<string, true> */
    private const STOP_WORDS = [
        'a' => true, 'an' => true, 'and' => true, 'are' => true, 'as' => true, 'at' => true,
        'be' => true, 'by' => true, 'for' => true, 'from' => true, 'in' => true, 'is' => true,
        'it' => true, 'of' => true, 'on' => true, 'or' => true, 'that' => true, 'the' => true,
        'this' => true, 'to' => true, 'was' => true, 'were' => true, 'with' => true,
    ];

    /** Structural/template terms cannot make a passage meaningful by themselves. */
    private const GENERIC_TERMS = [
        'academic' => true, 'appendix' => true, 'background' => true, 'chapter' => true,
        'aims' => true, 'contents' => true, 'definition' => true, 'determine' => true,
        'following' => true, 'introduction' => true, 'literature' => true, 'methodology' => true,
        'problem' => true, 'questions' => true, 'references' => true, 'research' => true,
        'scope' => true, 'statement' => true, 'study' => true, 'terms' => true,
    ];

    /** @return list<array<string, mixed>> */
    public function locate(string $source, string $candidate): array
    {
        return $this->locateScoped($source, $candidate, 0, mb_strlen($source), 0, mb_strlen($candidate));
    }

    /**
     * Locate only the chapter scopes consumed by the scorer, but return ranges
     * in the full, original strings displayed to the user.
     *
     * @return list<array<string, mixed>>
     */
    public function locateScoped(string $source, string $candidate, int $sourceStart, int $sourceEnd, int $candidateStart, int $candidateEnd): array
    {
        if (! $this->validScope($source, $sourceStart, $sourceEnd) || ! $this->validScope($candidate, $candidateStart, $candidateEnd)) {
            throw new ContentComparisonContextUnavailableException;
        }
        $sourceScope = mb_substr($source, $sourceStart, $sourceEnd - $sourceStart);
        $candidateScope = mb_substr($candidate, $candidateStart, $candidateEnd - $candidateStart);
        $sourceBase = strlen(mb_substr($source, 0, $sourceStart));
        $candidateBase = strlen(mb_substr($candidate, 0, $candidateStart));
        $sourceTokens = $this->tokens($sourceScope, $sourceBase, $source);
        $candidateTokens = $this->tokens($candidateScope, $candidateBase, $candidate);
        if (count($sourceTokens) < self::EXACT_MIN_TOKENS || count($candidateTokens) < self::EXACT_MIN_TOKENS) {
            return [];
        }

        $exact = $this->exact($source, $candidate, $sourceTokens, $candidateTokens);
        $partial = $this->partial($source, $candidate, $sourceTokens, $candidateTokens, $exact);

        return array_map(function (array $passage): array {
            unset($passage['_token_range']);

            return $passage;
        }, [...$exact, ...$partial]);
    }

    private function validScope(string $text, int $start, int $end): bool
    {
        return $start >= 0 && $end > $start && $end <= mb_strlen($text);
    }

    /**
     * @return list<array{term: string, byte_start: int, byte_end: int}>
     */
    private function tokens(string $text, int $baseByte, string $fullText): array
    {
        $maximumCharacters = min(2_000_000, max(1, (int) config('researchnav.similarity.comparison_maximum_characters')));
        if (mb_strlen($text) > $maximumCharacters) {
            throw new ContentComparisonCapacityException;
        }
        preg_match_all('/[\p{L}\p{N}][\p{L}\p{N}\p{M}\'’-]*/u', $text, $matches, PREG_OFFSET_CAPTURE);
        $tokens = [];
        foreach ($matches[0] as [$value, $start]) {
            $normalized = mb_strtolower($value);
            if ($normalized === '') {
                continue;
            }
            $tokens[] = ['term' => $normalized, 'byte_start' => $baseByte + $start, 'byte_end' => $baseByte + $start + strlen($value)];
            if (count($tokens) > min(200_000, max(1, (int) config('researchnav.similarity.comparison_maximum_tokens')))) {
                throw new ContentComparisonCapacityException;
            }
        }

        return $this->withPositions($fullText, $tokens);
    }

    /**
     * @param  list<array{term: string, byte_start: int, byte_end: int}>  $sourceTokens
     * @param  list<array{term: string, byte_start: int, byte_end: int}>  $candidateTokens
     * @return list<array<string, mixed>>
     */
    private function exact(string $source, string $candidate, array $sourceTokens, array $candidateTokens): array
    {
        $index = [];
        $candidateCount = count($candidateTokens);
        for ($start = 0; $start <= $candidateCount - self::EXACT_MIN_TOKENS; $start++) {
            $key = $this->sequenceKey($candidateTokens, $start, self::EXACT_MIN_TOKENS);
            $index[$key][] = $start;
        }

        $found = [];
        $sourceOccupied = [];
        $candidateOccupied = [];
        $sourceCount = count($sourceTokens);
        $examined = 0;
        for ($sourceStart = 0; $sourceStart <= $sourceCount - self::EXACT_MIN_TOKENS; $sourceStart++) {
            if (++$examined > self::MAX_EXAMINED_WINDOWS) {
                break;
            }
            if (! $this->meaningful($sourceTokens, $sourceStart, self::EXACT_MIN_TOKENS)) {
                continue;
            }
            $starts = $index[$this->sequenceKey($sourceTokens, $sourceStart, self::EXACT_MIN_TOKENS)] ?? [];
            if ($starts === []) {
                continue;
            }

            $best = null;
            foreach (array_slice($starts, 0, self::MAX_EXACT_CANDIDATES_PER_ANCHOR) as $candidateStart) {
                if ($this->overlapsTokenRange($sourceOccupied, $sourceStart, $sourceStart + self::EXACT_MIN_TOKENS)
                    || $this->overlapsTokenRange($candidateOccupied, $candidateStart, $candidateStart + self::EXACT_MIN_TOKENS)) {
                    continue;
                }
                [$matchSourceStart, $matchCandidateStart, $length] = $this->maximalExactMatch(
                    $sourceTokens,
                    $candidateTokens,
                    $sourceStart,
                    $candidateStart,
                );
                if (! $this->meaningful($sourceTokens, $matchSourceStart, $length)) {
                    continue;
                }
                if ($this->overlapsTokenRange($sourceOccupied, $matchSourceStart, $matchSourceStart + $length)
                    || $this->overlapsTokenRange($candidateOccupied, $matchCandidateStart, $matchCandidateStart + $length)) {
                    continue;
                }
                if ($best === null
                    || $length > $best[2]
                    || ($length === $best[2] && $matchCandidateStart < $best[1])) {
                    $best = [$matchSourceStart, $matchCandidateStart, $length];
                }
            }
            if ($best === null) {
                continue;
            }

            [$matchSourceStart, $matchCandidateStart, $length] = $best;
            $found[] = $this->passage('exact', $sourceTokens, $candidateTokens, $matchSourceStart, $matchCandidateStart, $length, 1.0)
                + ['_token_range' => [$matchSourceStart, $matchSourceStart + $length, $matchCandidateStart, $matchCandidateStart + $length]];
            $sourceOccupied[] = [$matchSourceStart, $matchSourceStart + $length];
            $candidateOccupied[] = [$matchCandidateStart, $matchCandidateStart + $length];
            $sourceStart = $matchSourceStart + $length - 1;
            if (count($found) >= self::MAX_PASSAGES) {
                break;
            }
        }

        return $found;
    }

    /**
     * Expand a verified five-token anchor in both directions. Calling this only
     * for indexed anchors preserves the minimum evidence requirement while
     * returning one maximal passage rather than arbitrary 12-token fragments.
     *
     * @param  list<array{term: string, byte_start: int, byte_end: int}>  $sourceTokens
     * @param  list<array{term: string, byte_start: int, byte_end: int}>  $candidateTokens
     * @return array{int, int, int}
     */
    private function maximalExactMatch(array $sourceTokens, array $candidateTokens, int $sourceStart, int $candidateStart): array
    {
        $matchSourceStart = $sourceStart;
        $matchCandidateStart = $candidateStart;
        while ($matchSourceStart > 0
            && $matchCandidateStart > 0
            && $sourceTokens[$matchSourceStart - 1]['term'] === $candidateTokens[$matchCandidateStart - 1]['term']) {
            $matchSourceStart--;
            $matchCandidateStart--;
        }

        $sourceEnd = $sourceStart + self::EXACT_MIN_TOKENS;
        $candidateEnd = $candidateStart + self::EXACT_MIN_TOKENS;
        $sourceCount = count($sourceTokens);
        $candidateCount = count($candidateTokens);
        while ($sourceEnd < $sourceCount
            && $candidateEnd < $candidateCount
            && $sourceTokens[$sourceEnd]['term'] === $candidateTokens[$candidateEnd]['term']) {
            $sourceEnd++;
            $candidateEnd++;
        }

        return [$matchSourceStart, $matchCandidateStart, $sourceEnd - $matchSourceStart];
    }

    /** @param list<array{int, int}> $occupied */
    private function overlapsTokenRange(array $occupied, int $start, int $end): bool
    {
        foreach ($occupied as [$occupiedStart, $occupiedEnd]) {
            if ($start < $occupiedEnd && $occupiedStart < $end) {
                return true;
            }
        }

        return false;
    }

    /** @param list<array{int, int, int, int}> $occupied */
    private function overlapsTokenWindows(array $occupied, int $sourceStart, int $candidateStart, int $length): bool
    {
        foreach ($occupied as [$occupiedSourceStart, $occupiedSourceEnd, $occupiedCandidateStart, $occupiedCandidateEnd]) {
            if (($sourceStart < $occupiedSourceEnd && $occupiedSourceStart < $sourceStart + $length)
                || ($candidateStart < $occupiedCandidateEnd && $occupiedCandidateStart < $candidateStart + $length)) {
                return true;
            }
        }

        return false;
    }

    /**
     * Find aligned local windows using uncommon, non-stopword terms then score
     * their actual token-set overlap. This is intentionally not a keyword
     * highlighter: a passage needs several shared substantive terms and a
     * defensible local Jaccard score.
     *
     * @param  list<array{term: string, byte_start: int, byte_end: int}>  $sourceTokens
     * @param  list<array{term: string, byte_start: int, byte_end: int}>  $candidateTokens
     * @param  list<array<string, mixed>>  $exact
     * @return list<array<string, mixed>>
     */
    private function partial(string $source, string $candidate, array $sourceTokens, array $candidateTokens, array $exact): array
    {
        $remaining = self::MAX_PASSAGES - count($exact);
        if ($remaining <= 0) {
            return [];
        }

        $candidateIndex = [];
        foreach ($candidateTokens as $position => $token) {
            if ($this->substantive($token['term'])) {
                $candidateIndex[$token['term']][] = $position;
            }
        }
        $occupied = $this->occupied($exact);
        $tokenOccupied = array_map(fn (array $passage): array => $passage['_token_range'], $exact);
        $proposals = [];
        $sourceCount = count($sourceTokens);
        $candidateCount = count($candidateTokens);
        $window = 12;
        $examined = 0;
        for ($sourceStart = 0; $sourceStart + 8 <= $sourceCount && $examined < self::MAX_EXAMINED_WINDOWS; $sourceStart += 4, $examined++) {
            $length = min($window, $sourceCount - $sourceStart);
            $votes = [];
            for ($offset = 0; $offset < $length; $offset++) {
                $term = $sourceTokens[$sourceStart + $offset]['term'];
                $positions = $candidateIndex[$term] ?? [];
                if (! $this->substantive($term) || count($positions) > 40) {
                    continue;
                }
                foreach ($positions as $candidatePosition) {
                    $candidateStart = $candidatePosition - $offset;
                    if ($candidateStart >= 0 && $candidateStart + $length <= $candidateCount) {
                        $votes[$candidateStart] = ($votes[$candidateStart] ?? 0) + 1;
                    }
                }
            }
            arsort($votes);
            foreach (array_slice(array_keys($votes), 0, 3) as $candidateStart) {
                if (count($proposals) >= self::MAX_PROPOSALS) {
                    break 2;
                }
                if ($this->overlapsTokenWindows($tokenOccupied, $sourceStart, (int) $candidateStart, $length)) {
                    continue;
                }
                $score = $this->localSimilarity($sourceTokens, $candidateTokens, $sourceStart, (int) $candidateStart, $length);
                if ($score === null || $score < 0.55) {
                    continue;
                }
                $proposal = $this->passage('partial', $sourceTokens, $candidateTokens, $sourceStart, (int) $candidateStart, $length, $score)
                    + ['_token_range' => [$sourceStart, $sourceStart + $length, (int) $candidateStart, (int) $candidateStart + $length]];
                if (! $this->overlaps($occupied, $proposal)) {
                    $proposals[] = $proposal;
                }
            }
        }

        usort($proposals, fn (array $left, array $right): int => $right['evidence_score'] <=> $left['evidence_score']
            ?: $left['source']['start_offset'] <=> $right['source']['start_offset']
            ?: $left['candidate']['start_offset'] <=> $right['candidate']['start_offset']);
        $selected = [];
        foreach ($proposals as $proposal) {
            if ($this->overlaps($occupied, $proposal)) {
                continue;
            }
            $selected[] = $proposal;
            $tokenOccupied[] = $proposal['_token_range'];
            $occupied[] = [$proposal['source']['start_offset'], $proposal['source']['end_offset'], $proposal['candidate']['start_offset'], $proposal['candidate']['end_offset']];
            if (count($selected) >= $remaining) {
                break;
            }
        }

        usort($selected, fn (array $left, array $right): int => $left['source']['start_offset'] <=> $right['source']['start_offset']
            ?: $left['candidate']['start_offset'] <=> $right['candidate']['start_offset']);

        return $selected;
    }

    /** @param list<array{term: string, byte_start: int, byte_end: int}> $tokens */
    private function sequenceKey(array $tokens, int $start, int $length): string
    {
        return implode("\x1f", array_column(array_slice($tokens, $start, $length), 'term'));
    }

    /** @param list<array{term: string, byte_start: int, byte_end: int}> $tokens */
    private function meaningful(array $tokens, int $start, int $length): bool
    {
        $substantive = [];
        foreach (array_slice($tokens, $start, $length) as $token) {
            if ($this->substantive($token['term'])) {
                $substantive[$token['term']] = true;
            }
        }

        $distinctive = array_filter(array_keys($substantive), fn (string $term): bool => ! isset(self::GENERIC_TERMS[$term]));

        return count($substantive) >= 2 && count($distinctive) >= 2;
    }

    private function substantive(string $term): bool
    {
        return mb_strlen($term) >= 3 && ! isset(self::STOP_WORDS[$term]);
    }

    /**
     * @param  list<array{term: string, byte_start: int, byte_end: int}>  $sourceTokens
     * @param  list<array{term: string, byte_start: int, byte_end: int}>  $candidateTokens
     */
    private function localSimilarity(array $sourceTokens, array $candidateTokens, int $sourceStart, int $candidateStart, int $length): ?float
    {
        $left = [];
        foreach (array_slice($sourceTokens, $sourceStart, $length) as $token) {
            if ($this->substantive($token['term'])) {
                $left[$token['term']] = true;
            }
        }
        $right = [];
        foreach (array_slice($candidateTokens, $candidateStart, $length) as $token) {
            if ($this->substantive($token['term'])) {
                $right[$token['term']] = true;
            }
        }
        $common = count(array_intersect_key($left, $right));
        $union = count($left + $right);

        $distinctiveCommon = array_filter(
            array_keys(array_intersect_key($left, $right)),
            fn (string $term): bool => ! isset(self::GENERIC_TERMS[$term]),
        );
        if (count($distinctiveCommon) < 3 || ! $this->orderedEvidence($sourceTokens, $candidateTokens, $sourceStart, $candidateStart, $length)) {
            return null;
        }

        return $common >= 4 && $union > 0 ? round($common / $union, 6) : null;
    }

    /** Require at least three shared distinctive terms to retain their order. */
    private function orderedEvidence(array $sourceTokens, array $candidateTokens, int $sourceStart, int $candidateStart, int $length): bool
    {
        $rightPositions = [];
        foreach (array_slice($candidateTokens, $candidateStart, $length) as $offset => $token) {
            if (! isset(self::GENERIC_TERMS[$token['term']]) && $this->substantive($token['term'])) {
                $rightPositions[$token['term']][] = $offset;
            }
        }
        $matched = 0;
        $last = -1;
        foreach (array_slice($sourceTokens, $sourceStart, $length) as $token) {
            if (isset(self::GENERIC_TERMS[$token['term']]) || ! $this->substantive($token['term'])) {
                continue;
            }
            foreach ($rightPositions[$token['term']] ?? [] as $position) {
                if ($position > $last) {
                    $last = $position;
                    $matched++;
                    break;
                }
            }
        }

        return $matched >= 3;
    }

    /**
     * @param  list<array{term: string, byte_start: int, byte_end: int}>  $sourceTokens
     * @param  list<array{term: string, byte_start: int, byte_end: int}>  $candidateTokens
     * @return array<string, mixed>
     */
    private function passage(string $type, array $sourceTokens, array $candidateTokens, int $sourceStart, int $candidateStart, int $length, float $score): array
    {
        return [
            'type' => $type,
            'source' => $this->location($sourceTokens[$sourceStart], $sourceTokens[$sourceStart + $length - 1]),
            'candidate' => $this->location($candidateTokens[$candidateStart], $candidateTokens[$candidateStart + $length - 1]),
            'evidence_score' => $score,
        ];
    }

    /** @return array{start_offset: int, end_offset: int, line_start: int, line_end: int, chapter?: int} */
    private function location(array $start, array $end): array
    {
        $location = [
            'start_offset' => $start['utf16_start'],
            'end_offset' => $end['utf16_end'],
            'line_start' => $start['line_start'],
            'line_end' => $end['line_end'],
        ];
        if ($start['chapter'] !== null) {
            $location['chapter'] = $start['chapter'];
        }

        return $location;
    }

    private function utf16Length(string $text): int
    {
        return intdiv(strlen(mb_convert_encoding($text, 'UTF-16LE', 'UTF-8')), 2);
    }

    /** @param list<array{term: string, byte_start: int, byte_end: int}> $tokens */
    private function withPositions(string $text, array $tokens): array
    {
        $offsets = [];
        foreach ($tokens as $token) {
            $offsets[$token['byte_start']] = true;
            $offsets[$token['byte_end']] = true;
        }
        $offsets = array_keys($offsets);
        sort($offsets, SORT_NUMERIC);
        preg_match_all('/^\s*(?:chapter|chap\.?|chpter|kabanata|tsapter)\s+([0-9]+|[ivxlcdm]+)\b/im', $text, $headings, PREG_OFFSET_CAPTURE);
        $chapters = array_map(fn (array $match): array => [
            'offset' => $match[1],
            'chapter' => ctype_digit($match[0]) ? (int) $match[0] : $this->romanToInteger(strtolower($match[0])),
        ], $headings[1] ?? []);
        $positions = [];
        $previous = 0;
        $utf16 = 0;
        $line = 1;
        $chapter = null;
        $chapterIndex = 0;
        foreach ($offsets as $offset) {
            $segment = substr($text, $previous, $offset - $previous);
            $utf16 += $this->utf16Length($segment);
            $line += substr_count($segment, "\n");
            while (isset($chapters[$chapterIndex]) && $chapters[$chapterIndex]['offset'] <= $offset) {
                $chapter = $chapters[$chapterIndex]['chapter'];
                $chapterIndex++;
            }
            $positions[$offset] = ['utf16' => $utf16, 'line' => $line, 'chapter' => $chapter];
            $previous = $offset;
        }
        foreach ($tokens as &$token) {
            $start = $positions[$token['byte_start']];
            $end = $positions[$token['byte_end']];
            $token += ['utf16_start' => $start['utf16'], 'utf16_end' => $end['utf16'], 'line_start' => $start['line'], 'line_end' => $end['line'], 'chapter' => $start['chapter']];
        }
        unset($token);

        return $tokens;
    }

    private function romanToInteger(string $value): ?int
    {
        $values = ['i' => 1, 'v' => 5, 'x' => 10, 'l' => 50, 'c' => 100, 'd' => 500, 'm' => 1000];
        $total = 0;
        $previous = 0;
        foreach (array_reverse(str_split($value)) as $character) {
            if (! isset($values[$character])) {
                return null;
            }
            $current = $values[$character];
            $total += $current < $previous ? -$current : $current;
            $previous = max($previous, $current);
        }

        return $total > 0 ? $total : null;
    }

    /** @param list<array<string, mixed>> $passages */
    private function occupied(array $passages): array
    {
        return array_map(fn (array $passage): array => [
            $passage['source']['start_offset'],
            $passage['source']['end_offset'],
            $passage['candidate']['start_offset'],
            $passage['candidate']['end_offset'],
        ], $passages);
    }

    /** @param list<array{int, int, int, int}> $occupied */
    private function overlaps(array $occupied, array $proposal): bool
    {
        foreach ($occupied as [$sourceStart, $sourceEnd, $candidateStart, $candidateEnd]) {
            if (($proposal['source']['start_offset'] < $sourceEnd && $sourceStart < $proposal['source']['end_offset'])
                || ($proposal['candidate']['start_offset'] < $candidateEnd && $candidateStart < $proposal['candidate']['end_offset'])) {
                return true;
            }
        }

        return false;
    }
}
