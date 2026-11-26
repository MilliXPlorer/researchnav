"""Compatibility facade for the modular textual-similarity pipeline."""

from __future__ import annotations

import math
import re
import unicodedata
from collections import Counter
from dataclasses import dataclass
from decimal import Decimal, ROUND_HALF_UP
from typing import Any, Callable, Iterable

import numpy as np
from scipy.sparse import csr_matrix

_TWELVE_PLACES = Decimal("0.000000000001")
_ORDINAL_NUMBER_RE = re.compile(r"\A\d+(?:st|nd|rd|th)\Z", re.IGNORECASE)
_CONTENT_TOKEN_RE = re.compile(r"(?u)\b[\w\d]{2,}\b")
_CHAPTER_HEADING = re.compile(
    r"(?im)^[ \t]*(?:chapter|chpter|kabanata|tsapter)[\s\u00a0]+"
    r"(?P<number>10|[1-9]|one|uno|two|three|four|five|six|seven|eight|nine|ten|"
    r"viii|vii|vi|iv|iii|ii|ix|x|v|i)"
    r"(?!\w)[ \t]*(?:[:.\-–—][ \t]*)?[^\r\n]*\r?$"
)
_BACK_MATTER_HEADING = re.compile(
    r"(?im)^[ \t]*(?:references(?:[ \t]+and[ \t]+bibliography)?|bibliography|"
    r"appendix|appendices|annex(?:es)?|curriculum[ \t]+vitae|questionnaires?|"
    r"research[ \t]+instrument)(?:[ \t]+[A-Z0-9]+)?"
    r"(?:[ \t]*[:.\-–—][^\r\n]*)?[ \t]*\r?$"
)
_INLINE_CHAPTER_HEADING = re.compile(
    r"\b(?:chapter|chpter|kabanata|tsapter)[\s\u00a0]+(?:10|[1-9]|one|uno|two|three|four|five|six|"
    r"seven|eight|nine|ten|viii|vii|vi|iv|iii|ii|ix|x|v|i)(?!\w)",
    re.IGNORECASE,
)
_FLAT_CHAPTER_HEADING = re.compile(
    r"(?<!\w)(?:CHAPTER|Chapter|CHPTER|Chpter|KABANATA|Kabanata|TSAPTER|Tsapter)[\s\u00a0]+"
    r"(?P<number>10|[1-9]|ONE|UNO|TWO|THREE|FOUR|FIVE|SIX|SEVEN|EIGHT|NINE|TEN|"
    r"VIII|VII|VI|IV|III|II|IX|X|V|I)"
    r"(?!\w)(?=[ \t]*(?:[:.\-–—]|[A-Z]))",
)
_FLAT_BACK_MATTER_HEADING = re.compile(
    r"(?<!\w)(?:REFERENCES|BIBLIOGRAPHY|APPENDICES|APPENDIX|ANNEXES|"
    r"CURRICULUM[ \t]+VITAE|QUESTIONNAIRES?|RESEARCH[ \t]+INSTRUMENT)(?!\w)"
)
_FLAT_NUMBERED_CHAPTER_HEADING = re.compile(
    r"(?<!\w)(?P<number>[2-5])[ \t]+"
    r"(?=(?:THE[ \t]+REVIEW[ \t]+OF[ \t]+RELATED[ \t]+LITERATURE|"
    r"REVIEW[ \t]+OF[ \t]+RELATED[ \t]+LITERATURE|"
    r"RESEARCH[ \t]+METHODOLOGY|METHODOLOGY|"
    r"PRESENTATION(?:,[ \t]+|[ \t]+)(?:ANALYSIS|INTERPRETATION)|"
    r"RESULTS[ \t]+AND[ \t]+DISCUSSION|"
    r"SUMMARY[ \t]+OF[ \t]+FINDINGS|SUMMARY(?:,[ \t]+|[ \t]+)"
    r"(?:CONCLUSIONS?|FINDINGS))\b)",
    re.IGNORECASE,
)
_FIRST_SECTION_TITLE = re.compile(
    r"(?im)^[ \t]*(?:SAKLAW[ \t]+AT[ \t]+SULIRANIN|THE[ \t]+PROBLEM[ \t]+AND[ \t]+ITS[ \t]+SCOPE)[ \t]*\r?$"
)
_NUMBER_WORDS = {
    word: number
    for number, word in enumerate(
        (
            "",
            "ONE",
            "TWO",
            "THREE",
            "FOUR",
            "FIVE",
            "SIX",
            "SEVEN",
            "EIGHT",
            "NINE",
            "TEN",
        )
    )
    if word
}
_ROMAN_NUMERALS = {
    "I": 1,
    "II": 2,
    "III": 3,
    "IV": 4,
    "V": 5,
    "VI": 6,
    "VII": 7,
    "VIII": 8,
    "IX": 9,
    "X": 10,
}
_CONTENT_STOPWORDS = frozenset(
    {
        "a",
        "an",
        "and",
        "are",
        "as",
        "at",
        "be",
        "by",
        "for",
        "from",
        "in",
        "is",
        "of",
        "on",
        "or",
        "that",
        "the",
        "to",
        "with",
        "ako",
        "ang",
        "ay",
        "bilang",
        "dahil",
        "din",
        "dito",
        "doon",
        "habang",
        "ito",
        "iyon",
        "kanilang",
        "kanyang",
        "kapag",
        "kasi",
        "kay",
        "kaya",
        "kung",
        "lang",
        "mga",
        "mula",
        "na",
        "namin",
        "nang",
        "ng",
        "ngunit",
        "ni",
        "nila",
        "nito",
        "o",
        "para",
        "pero",
        "rin",
        "sa",
        "sila",
        "siya",
        "tayo",
        "upang",
    }
)
_MAX_TOKEN_UTF8_BYTES = 100
_MAX_CONTENT_TOKENS = 500_000
_MAX_CONTENT_VOCABULARY = 50_000
_MAX_CONTENT_CORPUS_CHARACTERS = 100_000_000
_CONTENT_SCORE_BLOCK_CELLS = 250_000
_CONTENT_PREPROCESSING_VERSION = "content-paragraph.v1"
_DEFAULT_SEMANTIC_CALIBRATION = {
    "version": "researchnav-fasttext-100d-v1",
    "negative_baseline": 0.810757,
    "semantic_evidence_threshold": 0.42,
    "semantic_rescue_threshold": 0.55,
    "minimum_lexical_support": 0.04,
    "minimum_distinctive_terms": 2,
    "minimum_meaningful_tokens": 6,
}


@dataclass(frozen=True)
class _ChapterScope:
    text: str
    last_chapter: int
    # Python string offsets into the original, un-normalized input.  The scope
    # text can contain normalized/synthetic chapter markers, so callers must
    # not attempt to rediscover this range by searching for it.
    source_start: int
    source_end: int


try:
    from .cosine import source_cosine_scores
    from .fasttext_similarity import contextual_support
    from .stopwords import preprocess_title
    from .tfidf import title_tfidf_matrix
except ImportError:  # Direct script execution from Laravel's fixed command.
    from cosine import source_cosine_scores  # type: ignore[import-not-found,no-redef]
    from fasttext_similarity import contextual_support  # type: ignore[import-not-found,no-redef]
    from stopwords import preprocess_title  # type: ignore[import-not-found,no-redef]
    from tfidf import title_tfidf_matrix  # type: ignore[import-not-found,no-redef]


class InvalidWorkerInput(ValueError):
    """Raised when the worker protocol is malformed."""


class InvalidUploadedContentScope(InvalidWorkerInput):
    """Raised when an uploaded manuscript cannot be chapter-scoped."""

    def __init__(self, reason: str):
        super().__init__(reason)
        self.reason = reason


class SimilarityCapacityExceeded(RuntimeError):
    """Raised before a bounded similarity workload becomes expensive."""


def title_tokens(title: str) -> list[str]:
    """Backward-compatible name for deterministic title preprocessing."""
    return preprocess_title(title)


def matched_terms(left: Iterable[str], right: Iterable[str]) -> list[str]:
    """Return bounded lexical overlap without changing scoring tokens."""
    shared = sorted(set(left).intersection(right))
    return [
        term
        for term in shared
        if len(term) <= 100
        and any(character.isalpha() for character in term)
        and _ORDINAL_NUMBER_RE.fullmatch(term) is None
    ][:32]


def _bounded_terms(
    shared: Iterable[str], predicate: Callable[[str], bool] = lambda term: True
) -> list[str]:
    """Bound response terms by encoded size before taking the result limit."""
    return [
        term
        for term in sorted(shared)
        if len(term.encode("utf-8")) <= _MAX_TOKEN_UTF8_BYTES and predicate(term)
    ][:32]


def decimal_score(value: float) -> str:
    """Render a finite normalized component score at policy precision."""
    if not math.isfinite(value):
        raise ValueError("Score must be finite.")
    normalized = min(1.0, max(0.0, value))
    return format(
        Decimal(str(normalized)).quantize(_TWELVE_PLACES, rounding=ROUND_HALF_UP), "f"
    )


def percentage_score(score: str) -> str:
    """Compatibility utility; policy percentages are authoritative in PHP."""
    return format(
        (Decimal(score) * Decimal("100")).quantize(
            _TWELVE_PLACES, rounding=ROUND_HALF_UP
        ),
        "f",
    )


def record_text(record: dict[str, Any]) -> str:
    """Combine a record title with extracted content when content is available."""
    content = record.get("content")
    return (
        f"{record['title']}\n{content}"
        if isinstance(content, str) and content
        else record["title"]
    )


def _chapter_number(value: str) -> int:
    normalized = value.upper()
    if normalized == "UNO":
        return 1
    if normalized.isdigit():
        return int(normalized)
    if normalized in _NUMBER_WORDS:
        return _NUMBER_WORDS[normalized]
    return _ROMAN_NUMERALS[normalized]


def _structural_chapter_matches(text: str) -> list[re.Match[str]]:
    matches = []
    for match in _CHAPTER_HEADING.finditer(text):
        heading = match.group(0).strip()
        title_start = match.start("number") - match.start() + len(match.group("number"))
        title = heading[title_start:].lstrip(" \t:.-–—")
        if title and (
            len(title) > 120
            or title.endswith((".", "?", "!"))
            or (title[0].islower() and len(title.split()) > 3)
        ):
            continue
        matches.append(match)
    return matches


def _scope_from_matches(
    text: str, matches: list[re.Match[str]], back_matter: re.Pattern[str] | None
) -> _ChapterScope:
    headings = sorted(
        ((match, _chapter_number(match.group("number"))) for match in matches),
        key=lambda item: item[0].start(),
    )
    starts = [(match, number) for match, number in headings if number == 1]
    if not starts:
        raise InvalidWorkerInput("Chapter 1 was not detected.")

    start, _ = starts[-1]
    included = [(start, 1)]
    previous = 1
    # The scoring contract retains complete text after the selected Chapter 1
    # sequence (including trailing material); the range must describe that
    # exact input, rather than a rediscovered visual chapter slice.
    end = len(text)
    for match, number in headings:
        if match.start() <= start.start():
            continue
        if number <= previous:
            raise InvalidWorkerInput("Chapter headings are duplicated or out of order.")
        included.append((match, number))
        previous = number

    parts: list[str] = []
    position = start.start()
    for match, number in included:
        parts.append(text[position : match.start()])
        heading = match.group(0).strip()
        title_start = match.start("number") - match.start() + len(match.group("number"))
        title = heading[title_start:].lstrip(" \t:.-–—")
        parts.append(f"CHAPTER {number}" + (f" {title}" if title else ""))
        if (
            not title
            and match.end() < len(text)
            and not text[match.end()].isspace()
            and text[match.end()] not in ":.-–—"
        ):
            parts.append(" ")
        position = match.end()
    parts.append(text[position:end])
    scoped = "".join(parts).strip()
    if not scoped:
        raise InvalidWorkerInput("No chapter content was detected.")
    return _ChapterScope(scoped, included[-1][1], start.start(), end)


def _complete_scope_from_matches(text: str, matches: list[re.Match[str]]) -> _ChapterScope:
    headings = sorted(
        ((match, _chapter_number(match.group("number"))) for match in matches),
        key=lambda item: item[0].start(),
    )
    starts = [(match, number) for match, number in headings if number == 1]
    if not starts:
        raise InvalidWorkerInput("Chapter 1 was not detected.")
    candidates = []
    for start, _ in starts:
        boundary_match = _BACK_MATTER_HEADING.search(text, start.end())
        boundary = boundary_match.start() if boundary_match else len(text)
        following = []
        previous = 1
        invalid = False
        for match, number in headings:
            if match.start() <= start.start() or match.start() >= boundary:
                continue
            if number == previous:
                continue
            if number < previous:
                invalid = True
                break
            following.append((match, number))
            previous = number
        content = text[start.end() : boundary].strip(" \t\r\n:.-–—")
        if not invalid and content:
            candidates.append((start, boundary, following, previous))
    if not candidates:
        if any(text[start.end() :].strip(" \t\r\n:.-–—") for start, _ in starts):
            raise InvalidWorkerInput("Chapter headings are out of order.")
        raise InvalidWorkerInput("No chapter content was detected.")
    start, boundary, following, previous = max(
        candidates,
        key=lambda candidate: (candidate[3], len(candidate[2]), candidate[0].start()),
    )
    parts: list[str] = []
    position = start.start()
    for match, number in [(start, 1), *following]:
        parts.append(text[position : match.start()])
        heading = match.group(0).strip()
        title_start = match.start("number") - match.start() + len(match.group("number"))
        title = heading[title_start:].lstrip(" \t:.-–—")
        parts.append(f"CHAPTER {number}" + (f" {title}" if title else ""))
        if not title and match.end() < len(text) and not text[match.end()].isspace():
            parts.append(" ")
        position = match.end()
    parts.append(text[position:])
    scoped = "".join(parts).strip()
    content_after_heading = text[start.end() : boundary].strip(" \t\r\n:.-–—")
    if not scoped or not content_after_heading:
        raise InvalidWorkerInput("No chapter content was detected.")
    return _ChapterScope(scoped, previous, start.start(), len(text))


def _scope_from_first_section_title(
    text: str, matches: list[re.Match[str]]
) -> _ChapterScope:
    title = _FIRST_SECTION_TITLE.search(text)
    if title is None:
        raise InvalidWorkerInput("Chapter 1 was not detected.")
    following = sorted(
        (
            (match, _chapter_number(match.group("number")))
            for match in matches
            if match.start() > title.start()
        ),
        key=lambda item: item[0].start(),
    )
    if not any(number == 2 for _, number in following):
        raise InvalidWorkerInput("Chapter 2 was not detected after the first section.")
    synthetic = text[: title.start()] + "CHAPTER 1\n" + text[title.start() :]
    offset = len("CHAPTER 1\n")
    shifted_matches = list(_CHAPTER_HEADING.finditer(synthetic))
    if not any(match.start() >= title.start() + offset for match in shifted_matches):
        raise InvalidWorkerInput("Later chapter headings were not detected.")
    scope = _complete_scope_from_matches(synthetic, shifted_matches)
    return _ChapterScope(scope.text, scope.last_chapter, title.start(), len(text))


def _chapter_scope(text: str) -> _ChapterScope:
    matches = _structural_chapter_matches(text)
    return _scope_from_matches(text, matches, _BACK_MATTER_HEADING)


def _flattened_chapter_scope(text: str) -> _ChapterScope:
    headings = list(_FLAT_CHAPTER_HEADING.finditer(text))
    starts = [
        match for match in headings if _chapter_number(match.group("number")) == 1
    ]
    if not starts:
        return _scope_from_matches(text, headings, _FLAT_BACK_MATTER_HEADING)

    start = starts[-1]
    boundary_match = _FLAT_BACK_MATTER_HEADING.search(text, start.end())
    boundary = boundary_match.start() if boundary_match else len(text)
    combined = [
        match for match in headings if start.start() <= match.start() < boundary
    ]
    combined.extend(
        match
        for match in _FLAT_NUMBERED_CHAPTER_HEADING.finditer(text)
        if start.start() < match.start() < boundary
        and not any(
            heading.start() <= match.start() < heading.end() for heading in headings
        )
        and not re.search(
            r"(?:TABLE|FIGURE)[ \t]+$",
            text[max(start.start(), match.start() - 32) : match.start()],
            re.IGNORECASE,
        )
    )
    combined.sort(key=lambda match: match.start())
    selected = [start]
    expected = 2
    for match in combined:
        if match.start() <= start.start():
            continue
        number = _chapter_number(match.group("number"))
        explicit = match.re is _FLAT_CHAPTER_HEADING
        if number == expected:
            selected.append(match)
            expected += 1
        elif explicit and number > expected:
            selected.append(match)
            expected = number + 1
        elif number > expected:
            continue
        elif explicit and number >= 2:
            continue
    return _scope_from_matches(text, selected, _FLAT_BACK_MATTER_HEADING)


def _uploaded_content_scope(text: str) -> _ChapterScope:
    """Keep complete content from Chapter 1 using line or flattened headings."""
    line_matches = _structural_chapter_matches(text)
    flat_matches = list(_FLAT_CHAPTER_HEADING.finditer(text))
    line_numbers = [_chapter_number(match.group("number")) for match in line_matches]
    upper_text = text.upper()
    has_toc = "TABLE OF CONTENTS" in upper_text or "TALAAN NG NILALAMAN" in upper_text
    if 1 in line_numbers and any(number > 1 for number in line_numbers[: line_numbers.index(1)]) and not has_toc:
        raise InvalidUploadedContentScope("chapter_order_invalid")
    if has_toc:
        chapter_one_matches = [match for match in line_matches if _chapter_number(match.group("number")) == 1]
        if len(chapter_one_matches) == 1:
            only = chapter_one_matches[0]
            heading = only.group(0).strip()
            title_start = only.start("number") - only.start() + len(only.group("number"))
            trailing = heading[title_start:].strip(" \t:.-–—")
            if trailing and re.search(r"\s\d+$", trailing):
                raise InvalidUploadedContentScope("chapter_one_not_found")
    prefer_flattened = "\n" not in text and len(flat_matches) > 1
    try:
        return _complete_scope_from_matches(
            text, flat_matches if prefer_flattened else line_matches
        )
    except InvalidWorkerInput as exception:
        try:
            return _complete_scope_from_matches(
                text, line_matches if prefer_flattened else flat_matches
            )
        except InvalidWorkerInput as fallback_exception:
            try:
                return _scope_from_first_section_title(text, line_matches)
            except InvalidWorkerInput:
                message = f"{exception} {fallback_exception}".lower()
                if "out of order" in message or "duplicated" in message:
                    reason = "chapter_order_invalid"
                elif "no chapter content" in message:
                    reason = "chapter_scope_empty"
                else:
                    reason = "chapter_one_not_found"
                raise InvalidUploadedContentScope(reason) from exception


def uploaded_content_scope_diagnostic(
    text: str, require_chapter_one: bool = True
) -> dict[str, Any]:
    """Return bounded structural metadata without returning manuscript content."""
    if require_chapter_one:
        scope = _uploaded_content_scope(text)
        scoped_text = scope.text
    else:
        matches = _structural_chapter_matches(text)
        if not matches:
            matches = list(_FLAT_CHAPTER_HEADING.finditer(text))
        if not matches:
            raise InvalidUploadedContentScope("chapter_one_not_found")
        ordered = [_chapter_number(match.group("number")) for match in matches]
        if 1 in ordered:
            scope = _uploaded_content_scope(text)
        else:
            first = matches[0]
            boundary_match = _BACK_MATTER_HEADING.search(text, first.end())
            boundary = boundary_match.start() if boundary_match else len(text)
            bounded = [
                (match, _chapter_number(match.group("number")))
                for match in matches
                if match.start() < boundary
            ]
            if any(current <= previous for (_, previous), (_, current) in zip(bounded, bounded[1:])):
                raise InvalidUploadedContentScope("chapter_order_invalid")
            if not text[first.end() : boundary].strip(" \t\r\n:.-–—"):
                raise InvalidUploadedContentScope("chapter_scope_empty")
            scope = _ChapterScope(
                text[first.start() : boundary].strip(), bounded[-1][1], first.start(), boundary
            )
        scoped_text = scope.text
    chapters = []
    chapter_text = scope.text
    for match in [
        *_structural_chapter_matches(chapter_text),
        *_FLAT_CHAPTER_HEADING.finditer(chapter_text),
    ]:
        chapter = _chapter_number(match.group("number"))
        if chapter not in chapters:
            chapters.append(chapter)
    if require_chapter_one and 1 not in chapters:
        chapters.insert(0, 1)
    return {
        "status": "valid",
        "chapters": chapters,
        "scope_characters": len(scope.text),
    }


def _normalize_content(text: str) -> str:
    return " ".join(
        unicodedata.normalize("NFC", text.lower())
        .replace("\r\n", "\n")
        .replace("\r", "\n")
        .split()
    )


_CONTENT_BOILERPLATE_LINE = re.compile(
    r"^(?:chapter\s+(?:[0-9]+|[ivxlcdm]+)(?:\s*[-:.)]?\s*(?:introduction|methodology|results?|discussion|conclusion))?|"
    r"the\s+problem\s+and\s+its\s+scope|background\s+of\s+the\s+study|"
    r"statement\s+of\s+the\s+problem|significance\s+of\s+the\s+study|"
    r"scope\s+and\s+(?:delimitations|limitations)|definition\s+of\s+terms|"
    r"review\s+of\s+related\s+literature|research\s+methodology|"
    r"table\s+of\s+contents|references|bibliography|appendix(?:es)?)$",
    re.IGNORECASE,
)
_CONTENT_TEMPLATE_SENTENCE = re.compile(
    r"^(?:this\s+study\s+aims\s+to\s+determine\s+the\s+following\s+research\s+questions|"
    r"specifically,?\s+it\s+seeks\s+to\s+answer\s+the\s+following\s+questions)[.!?]?$",
    re.IGNORECASE,
)


def _content_scoring_text(text: str) -> str:
    """Remove standalone manuscript furniture while retaining substantive lines."""
    normalized_lines = [" ".join(line.split()) for line in text.splitlines()]
    frequencies = Counter(line.casefold() for line in normalized_lines if line)
    kept = []
    for line in normalized_lines:
        if not line or _CONTENT_BOILERPLATE_LINE.fullmatch(line):
            continue
        if _CONTENT_TEMPLATE_SENTENCE.fullmatch(line):
            continue
        # Repeated short lines are typical page headers/footers, not body text.
        if frequencies[line.casefold()] >= 3 and len(line.split()) <= 12:
            continue
        if re.fullmatch(r"(?:page\s+)?\d+", line, re.IGNORECASE):
            continue
        kept.append(line)
    return _normalize_content("\n".join(kept))


def _utf16_offset(text: str, character_offset: int) -> int:
    return len(text[:character_offset].encode("utf-16-le")) // 2


def _content_paragraphs(text: str) -> list[dict[str, Any]]:
    """Segment and account for the complete scoped manuscript."""
    repeated = Counter(
        " ".join(match.group(0).split()).casefold()
        for match in re.finditer(r"[^\r\n]+", text)
        if match.group(0).strip()
    )

    blocks = list(
        re.finditer(
            r"\S(?:.*?\S)?(?=(?:\r?\n){2,}|\Z)",
            text,
            re.DOTALL,
        )
    )

    if len(blocks) <= 1:
        blocks = list(re.finditer(r"[^\r\n]+", text))

    paragraphs = []
    previous_end = 0
    previous_utf16_end = 0

    for index, block in enumerate(blocks):
        original = block.group(0).strip()
        leading = len(block.group(0)) - len(block.group(0).lstrip())
        start = block.start() + leading
        end = start + len(original)

        start_offset = previous_utf16_end + (
            len(text[previous_end:start].encode("utf-16-le")) // 2
        )
        end_offset = start_offset + (
            len(original.encode("utf-16-le")) // 2
        )

        previous_end = end
        previous_utf16_end = end_offset

        normalized_line = " ".join(original.split())
        reason = None

        if not normalized_line or not re.search(r"\w", normalized_line, re.UNICODE):
            reason = "empty_or_non_substantive"
        elif re.fullmatch(r"(?:page\s+)?\d+", normalized_line, re.IGNORECASE):
            reason = "page_number"
        elif _CONTENT_BOILERPLATE_LINE.fullmatch(normalized_line):
            reason = "structural_heading"
        elif _CONTENT_TEMPLATE_SENTENCE.fullmatch(normalized_line):
            reason = "verified_boilerplate"
        elif repeated[normalized_line.casefold()] >= 3 and len(normalized_line.split()) <= 12:
            reason = "repeated_header_footer"

        scoring = "" if reason else _normalize_content(original)
        terms = _content_terms(scoring) if scoring else Counter()

        if reason is None and len(terms) < 2:
            reason = "empty_or_non_substantive"
            scoring = ""
            terms = Counter()

        paragraphs.append({
            "index": index,
            "text": original,
            "scoring_text": scoring,
            "start_offset": start_offset,
            "end_offset": end_offset,
            "eligible": reason is None,
            "exclusion_reason": reason,
            "terms": terms,
        })

    return paragraphs

def _content_terms(text: str) -> Counter[str]:
    return _content_terms_with_vocabulary(text, None)


def _content_terms_with_vocabulary(
    text: str, vocabulary: set[str] | None
) -> Counter[str]:
    terms: Counter[str] = Counter()
    token_count = 0
    for match in _CONTENT_TOKEN_RE.finditer(text):
        term = match.group(0).casefold()
        token_count += 1
        if token_count > _MAX_CONTENT_TOKENS:
            raise SimilarityCapacityExceeded("The content token limit was exceeded.")
        if term in _CONTENT_STOPWORDS or term == "chapter" or term.isdigit():
            continue
        if term not in terms and len(terms) >= _MAX_CONTENT_VOCABULARY:
            raise SimilarityCapacityExceeded(
                "The content vocabulary limit was exceeded."
            )
        if vocabulary is not None and term not in vocabulary:
            if len(vocabulary) >= _MAX_CONTENT_VOCABULARY:
                raise SimilarityCapacityExceeded(
                    "The content vocabulary limit was exceeded."
                )
            vocabulary.add(term)
        terms[term] += 1
    return terms


def _content_cosine(
    left: Counter[str], right: Counter[str], inverse_frequency: dict[str, float]
) -> float:
    if not left or not right:
        return 0.0
    left_vector = {
        term: count * inverse_frequency[term] for term, count in left.items()
    }
    right_vector = {
        term: count * inverse_frequency[term] for term, count in right.items()
    }
    numerator = sum(
        left_vector[term] * right_vector[term]
        for term in left_vector.keys() & right_vector.keys()
    )
    left_norm = math.sqrt(sum(value * value for value in left_vector.values()))
    right_norm = math.sqrt(sum(value * value for value in right_vector.values()))
    if not left_norm or not right_norm:
        return 0.0
    return min(1.0, max(0.0, numerator / (left_norm * right_norm)))


def _content_tfidf_matrix(
    paragraphs: list[dict[str, Any]], inverse_frequency: dict[str, float]
) -> csr_matrix:
    vocabulary = {term: index for index, term in enumerate(inverse_frequency)}
    rows: list[int] = []
    columns: list[int] = []
    values: list[float] = []
    for row, paragraph in enumerate(paragraphs):
        weighted = {
            vocabulary[term]: count * inverse_frequency[term]
            for term, count in paragraph["terms"].items()
            if term in vocabulary
        }
        norm = math.sqrt(sum(value * value for value in weighted.values()))
        if not norm:
            continue
        for column, value in weighted.items():
            rows.append(row)
            columns.append(column)
            values.append(value / norm)
    return csr_matrix(
        (values, (rows, columns)),
        shape=(len(paragraphs), len(vocabulary)),
        dtype=np.float32,
    )


class SimilarityDeadlineExceeded(RuntimeError):
    pass


def _check_deadline(deadline_check):
    if deadline_check is not None:
        deadline_check()


def _content_semantic_matrix(
    paragraphs: list[dict[str, Any]], model: Any, cache: Any | None = None,
    deadline_check=None,
) -> tuple[np.ndarray, np.ndarray, int]:
    generated = 0
    dimension = int(model.get_dimension()) if hasattr(model, "get_dimension") else 0

    matrix = np.zeros((len(paragraphs), dimension), dtype=np.float32)
    available = np.zeros(len(paragraphs), dtype=bool)

    for index, paragraph in enumerate(paragraphs):
        _check_deadline(deadline_check)
        text = paragraph["scoring_text"]
        cached = cache.get(text) if cache is not None else None

        if cached is None:
            vector = np.asarray(
                model.get_sentence_vector(" ".join(text.split())),
                dtype=np.float32,
            )
            generated += 1
        else:
            vector = np.asarray(cached, dtype=np.float32)

        if not dimension and vector.ndim == 1 and vector.size:
            dimension = int(vector.size)
            matrix = np.zeros(
                (len(paragraphs), dimension), dtype=np.float32
            )

        if (
            vector.ndim != 1
            or vector.size != dimension
            or not np.isfinite(vector).all()
        ):
            continue

        norm = float(np.linalg.norm(vector))

        if not math.isfinite(norm) or norm == 0.0:
            continue

        matrix[index] = vector / norm
        available[index] = True

        if cache is not None and cached is None:
            cache.put(text, vector)

    return matrix, available, generated


def _calibrated_semantic(raw: float, baseline: float) -> float:
    if not math.isfinite(raw) or not 0.0 <= baseline < 1.0:
        return 0.0
    return min(1.0, max(0.0, (raw - baseline) / (1.0 - baseline)))


def _compare_uploaded_content(
    uploaded_content: str, candidates: list[dict[str, Any]], fasttext_model: Any | None = None,
    fasttext_state: str = "dependency_unavailable", repository_vector_cache: Any | None = None,
    semantic_calibration: dict[str, Any] | None = None,
    deadline_check=None,
) -> list[dict[str, Any]]:
    """Score complete manuscripts through paragraph TF-IDF and optional FastText."""
    _check_deadline(deadline_check)
    calibration = {**_DEFAULT_SEMANTIC_CALIBRATION, **(semantic_calibration or {})}
    baseline = float(calibration["negative_baseline"])
    upload = _uploaded_content_scope(uploaded_content)
    upload_paragraphs = _content_paragraphs(upload.text)
    eligible_upload = [paragraph for paragraph in upload_paragraphs if paragraph["eligible"]]
    if not eligible_upload:
        return []

    comparable: list[tuple[dict[str, Any], list[dict[str, Any]]]] = []
    corpus_characters = 0
    for candidate in candidates:
        _check_deadline(deadline_check)
        content = candidate.get("content")
        if not isinstance(content, str) or not content:
            continue
        try:
            scope = _uploaded_content_scope(content)
        except InvalidWorkerInput:
            continue
        paragraphs = _content_paragraphs(scope.text)
        eligible = [paragraph for paragraph in paragraphs if paragraph["eligible"]]
        if not eligible:
            continue
        corpus_characters += sum(len(paragraph["scoring_text"]) for paragraph in eligible)
        if corpus_characters > _MAX_CONTENT_CORPUS_CHARACTERS:
            raise SimilarityCapacityExceeded("The content corpus limit was exceeded.")
        comparable.append((candidate, eligible))

    repository_paragraphs = [paragraph for _, paragraphs in comparable for paragraph in paragraphs]
    document_frequency = Counter()
    for paragraph in repository_paragraphs:
        document_frequency.update(paragraph["terms"].keys())
    document_count = max(1, len(repository_paragraphs))
    inverse_frequency = {
        term: math.log((1 + document_count) / (1 + frequency)) + 1
        for term, frequency in document_frequency.items()
    }
    for paragraph in eligible_upload:
        for term in paragraph["terms"]:
            inverse_frequency.setdefault(term, math.log(1 + document_count) + 1)

    all_paragraphs = [*eligible_upload, *repository_paragraphs]
    all_tfidf = _content_tfidf_matrix(all_paragraphs, inverse_frequency)
    upload_tfidf = all_tfidf[:len(eligible_upload)]
    repository_tfidf = all_tfidf[len(eligible_upload):]
    upload_vectors = repository_vectors = None
    upload_available = repository_available = None
    repository_vectors_generated = 0
    if fasttext_model is not None:
        upload_vectors, upload_available, _ = _content_semantic_matrix(
            eligible_upload, fasttext_model,
            deadline_check=deadline_check,
        )
        repository_vectors, repository_available, repository_vectors_generated = _content_semantic_matrix(
            repository_paragraphs, fasttext_model, repository_vector_cache,
            deadline_check=deadline_check,
        )

    ranked: list[tuple[float, int, bool, list[str], dict[str, Any]]] = []
    repository_cursor = 0

    for candidate, candidate_paragraphs in comparable:
        _check_deadline(deadline_check)
        exact_text = len(candidate_paragraphs) == len(eligible_upload) and all(
            left["scoring_text"] == right["scoring_text"]
            for left, right in zip(eligible_upload, candidate_paragraphs, strict=True)
        )
        weighted = lexical_weighted = semantic_weighted = total_weight = 0.0
        raw_semantic_maximum = 0.0
        matched = 0
        highest = 0.0
        evidence = []
        shared_terms: set[str] = set()
        candidate_start = repository_cursor
        candidate_end = candidate_start + len(candidate_paragraphs)
        repository_cursor = candidate_end
        block_size = max(1, _CONTENT_SCORE_BLOCK_CELLS // len(eligible_upload))
        best_by_source: list[tuple[float, float, float | None, dict[str, Any] | None]] = [
            (0.0, 0.0, None, None) for _ in eligible_upload
        ]
        for block_start in range(candidate_start, candidate_end, block_size):
            _check_deadline(deadline_check)
            block_end = min(candidate_end, block_start + block_size)
            lexical_scores = (upload_tfidf @ repository_tfidf[block_start:block_end].T).toarray()
            lexical_scores = np.clip(lexical_scores, 0.0, 1.0)
            lexical_scores[np.isclose(lexical_scores, 1.0, rtol=0.0, atol=1e-6)] = 1.0
            semantic_scores = None
            if upload_vectors is not None and repository_vectors is not None:
                cosine = upload_vectors @ repository_vectors[block_start:block_end].T
                semantic_scores = np.clip((cosine - baseline) / (1.0 - baseline), 0.0, 1.0)
                semantic_scores[np.isclose(semantic_scores, 1.0, rtol=0.0, atol=1e-6)] = 1.0
            combined_scores = lexical_scores.astype(np.float64)
            semantic_mask = None

            if semantic_scores is not None:
                semantic_mask = (
                    upload_available[:, None]
                    & repository_available[None, block_start:block_end]
                )

                combined_scores[semantic_mask] = (
                    combined_scores[semantic_mask]
                    + semantic_scores[semantic_mask].astype(np.float64)
                ) / 2.0

            best_target_indices = np.argmax(combined_scores, axis=1)

            for source_index, local_target_index in enumerate(best_target_indices):
                target_index = block_start + int(local_target_index)
                target = repository_paragraphs[target_index]

                combined = float(
                    combined_scores[source_index, local_target_index]
                )
                lexical = float(
                    lexical_scores[source_index, local_target_index]
                )

                semantic = None

                if (
                    semantic_mask is not None
                    and semantic_mask[source_index, local_target_index]
                ):
                    semantic = float(
                        semantic_scores[source_index, local_target_index]
                    )

                best = best_by_source[source_index]

                if combined > best[0] or (
                    combined == best[0]
                    and target["index"] < (best[3] or {}).get("index", 1 << 30)
                ):
                    best_by_source[source_index] = (
                        combined,
                        lexical,
                        semantic,
                        target,
                    )
        for source_index, source in enumerate(eligible_upload):
            weight = min(200, max(1, sum(source["terms"].values())))
            combined, lexical, semantic, target = best_by_source[source_index]
            if semantic is not None:
                raw_semantic_maximum = max(raw_semantic_maximum, baseline + semantic * (1.0 - baseline))
            common = source["terms"].keys() & target["terms"].keys() if target is not None else set()
            distinctive_overlap = len(common)
            meaningful_tokens = min(sum(source["terms"].values()), sum(target["terms"].values())) if target is not None else 0
            lexical_valid = lexical >= 0.1
            semantic_valid = semantic is not None and semantic >= float(calibration["semantic_evidence_threshold"]) and meaningful_tokens >= int(calibration["minimum_meaningful_tokens"]) and (
                (lexical >= float(calibration["minimum_lexical_support"]) and distinctive_overlap >= int(calibration["minimum_distinctive_terms"]))
                or semantic >= float(calibration["semantic_rescue_threshold"])
            )
            valid = target is not None and (lexical_valid or semantic_valid)
            if valid:
                matched += 1
                weighted += combined * weight
                lexical_weighted += lexical * weight
                semantic_weighted += (semantic or 0.0) * weight
                highest = max(highest, combined)
                shared_terms.update(common)
                evidence.append([
                    source["index"],
                    target["index"],
                    source["start_offset"],
                    source["end_offset"],
                    target["start_offset"],
                    target["end_offset"],
                    decimal_score(lexical),
                    decimal_score(semantic) if semantic is not None else None,
                    decimal_score(combined),
                    "exact" if source["scoring_text"] == target["scoring_text"] else ("semantic" if semantic_valid and lexical < 0.25 and semantic > lexical else "partial"),
                ])
            elif target is not None and (lexical > 0.0 or (semantic is not None and semantic > 0.0)):
                evidence.append([
                    source["index"], target["index"], source["start_offset"], source["end_offset"],
                    target["start_offset"], target["end_offset"], decimal_score(lexical),
                    decimal_score(semantic) if semantic is not None else None,
                    decimal_score(combined), "weak",
                ])
            total_weight += weight
        score = weighted / total_weight if total_weight else 0.0
        exact = exact_text and matched == len(eligible_upload) and score >= 0.995
        metadata = {
            "paragraph_contract_version": "content-paragraph.v2",
            "semantic_calibration_version": calibration["version"],
            "semantic_negative_baseline": decimal_score(baseline),
            "total_extracted_paragraphs": len(upload_paragraphs),
            "eligible_uploaded_paragraphs": len(eligible_upload),
            "excluded_uploaded_paragraphs": len(upload_paragraphs) - len(eligible_upload),
            "accounted_uploaded_paragraphs": len(upload_paragraphs),
            "matched_uploaded_paragraphs": matched,
            "matched_content_coverage": decimal_score(matched / len(eligible_upload)),
            "highest_paragraph_similarity": decimal_score(highest),
            "lexical_contribution": decimal_score(lexical_weighted / total_weight if total_weight else 0.0),
            "semantic_contribution": decimal_score(semantic_weighted / total_weight if total_weight and fasttext_model is not None else 0.0) if fasttext_model is not None else None,
            "raw_semantic_cosine_maximum": decimal_score(raw_semantic_maximum) if fasttext_model is not None else None,
            "fasttext_availability": fasttext_state,
            "paragraph_matches": evidence,
        }
        ranked.append((
            score,
            candidate["id"],
            exact,
            _bounded_terms(shared_terms, lambda term: _ORDINAL_NUMBER_RE.fullmatch(term) is None),
            metadata,
        ))

    results: list[dict[str, Any]] = []
    for score, candidate_id, exact, shared, metadata in sorted(
        ranked, key=lambda item: (-item[2], -item[0], item[1])
    )[:10]:
        rendered_score = decimal_score(score)
        if rendered_score == "0.000000000000":
            continue
        results.append(
            {
                "matched_research_id": candidate_id,
                "title_similarity_score": "0.000000000000",
                "content_similarity_score": rendered_score,
                "matched_terms": shared,
                "fasttext_support_score": metadata["semantic_contribution"],
                "exact_content_match": exact,
                "content_checker_metadata": metadata,
            }
        )
    return results


def _content_scores(
    source: dict[str, Any], candidates: list[dict[str, Any]]
) -> dict[int, float | None]:
    """Score only pairs with two extracted full-text projections."""
    if not isinstance(source.get("content"), str) or not source["content"]:
        return {candidate["id"]: None for candidate in candidates}
    available = [
        candidate
        for candidate in candidates
        if isinstance(candidate.get("content"), str) and candidate["content"]
    ]
    matrix = title_tfidf_matrix(
        [source["content"], *(candidate["content"] for candidate in available)]
    )
    values = source_cosine_scores(matrix)
    by_id = {
        candidate["id"]: value
        for candidate, value in zip(available, values, strict=True)
    }
    return {candidate["id"]: by_id.get(candidate["id"]) for candidate in candidates}


def compare_titles(
    source: dict[str, Any],
    candidates: Iterable[dict[str, Any]],
    fasttext_model: Any | None,
) -> list[dict[str, Any]]:
    """Emit independent title/content TF-IDF cosine components only."""
    candidate_list = list(candidates)
    all_records = [source, *candidate_list]
    comparison_texts = [record_text(record) for record in all_records]
    token_lists = [preprocess_title(record["title"]) for record in all_records]
    title_scores = source_cosine_scores(
        title_tfidf_matrix([record["title"] for record in all_records])
    )
    content_scores = _content_scores(source, candidate_list)
    source_tokens = set(token_lists[0])
    ranked_results: list[tuple[float, int, dict[str, Any]]] = []

    for candidate, candidate_text, tokens, title_value in zip(
        candidate_list,
        comparison_texts[1:],
        token_lists[1:],
        title_scores,
        strict=True,
    ):
        content_value = content_scores[candidate["id"]]
        support = None
        if fasttext_model is not None:
            try:
                support = contextual_support(
                    fasttext_model, comparison_texts[0], candidate_text
                )
            except (TypeError, ValueError, ArithmeticError, RuntimeError):
                # Model errors can include runtime/model details, so this is
                # deliberately converted to generic supporting-only context.
                support = None
        result = {
            "matched_research_id": candidate["id"],
            "title_similarity_score": decimal_score(title_value),
            "content_similarity_score": decimal_score(content_value)
            if content_value is not None
            else None,
            "fasttext_score": decimal_score(support.score)
            if support is not None
            else None,
            "matched_terms": matched_terms(source_tokens, tokens),
            "contextual_analysis": (
                support.analysis
                if support is not None
                else "FastText supporting context unavailable."
            ),
        }
        # PHP performs all weighted final-score calculation and classification.
        ranked_results.append((title_value, candidate["id"], result))

    # Deterministic ranking makes equal title scores stable across deployments.
    return [
        result
        for _, _, result in sorted(ranked_results, key=lambda item: (-item[0], item[1]))
    ]


def compare_query(
    query: str,
    candidates: Iterable[dict[str, Any]],
    fasttext_model: Any | None,
    uploaded_content: bool = False,
    repository_vector_cache: Any | None = None,
    semantic_calibration: dict[str, Any] | None = None,
    deadline_check=None,
) -> list[dict[str, Any]]:
    """Emit independent components for a typed query or uploaded manuscript."""
    candidate_list = list(candidates)
    if uploaded_content:
        return _compare_uploaded_content(
            query, candidate_list, fasttext_model,
            "available" if fasttext_model is not None else "dependency_unavailable",
            repository_vector_cache, semantic_calibration,
            deadline_check=deadline_check,
        )
    comparison_texts = [
        query,
        *(
            candidate.get("content", "") if uploaded_content else record_text(candidate)
            for candidate in candidate_list
        ),
    ]

    token_lists = [preprocess_title(text) for text in comparison_texts]
    title_scores = source_cosine_scores(
        title_tfidf_matrix(
            [query, *(candidate["title"] for candidate in candidate_list)]
        )
    )
    metadata_scores = source_cosine_scores(
        title_tfidf_matrix(
            [query, *(candidate.get("metadata", "") for candidate in candidate_list)]
        )
    )
    available = [
        candidate
        for candidate in candidate_list
        if isinstance(candidate.get("content"), str) and candidate["content"]
    ]
    content_texts = [query, *(candidate["content"] for candidate in available)]
    content_values = source_cosine_scores(title_tfidf_matrix(content_texts))
    content_scores = {
        candidate["id"]: value
        for candidate, value in zip(available, content_values, strict=True)
    }
    query_tokens = set(token_lists[0])
    ranked_results: list[tuple[float, int, dict[str, Any]]] = []

    for candidate, candidate_text, tokens, title_value, metadata_value in zip(
        candidate_list,
        comparison_texts[1:],
        token_lists[1:],
        title_scores,
        metadata_scores,
        strict=True,
    ):
        content_value = content_scores.get(candidate["id"])
        title_score = decimal_score(title_value)
        support = None
        if fasttext_model is not None:
            try:
                semantic_text = candidate.get("content") or candidate["title"]
                support = contextual_support(fasttext_model, query, semantic_text)
            except (TypeError, ValueError, ArithmeticError, RuntimeError):
                # Public FastText is supporting-only: a model/vector fault must
                # not prevent deterministic TF-IDF/cosine scoring.
                support = None
        result = {
            "matched_research_id": candidate["id"],
            "title_similarity_score": (
                title_score
                if title_value > 0
                else decimal_score(metadata_value)
            ),
            "content_similarity_score": decimal_score(content_value)
            if content_value is not None
            else None,
            "matched_terms": matched_terms(
                query_tokens,
                [*tokens, *preprocess_title(candidate.get("metadata", ""))],
            ),
            "fasttext_support_score": (
                decimal_score(support.score) if support is not None else None
            ),
        }
        ranked_results.append((title_value, candidate["id"], result))

    return [
        result
        for _, _, result in sorted(ranked_results, key=lambda item: (-item[0], item[1]))
    ]
