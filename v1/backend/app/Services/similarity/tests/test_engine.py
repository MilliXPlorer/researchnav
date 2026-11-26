import json
import os
import subprocess
import sys
from io import BytesIO, StringIO
from pathlib import Path

import pytest

from similarity import cli as cli_module
from similarity.engine import (
    InvalidWorkerInput,
    compare_query,
    compare_titles,
    decimal_score,
    matched_terms,
    title_tokens,
)
import similarity.engine as engine_module
from similarity.stopwords import preprocess_title


class FakeFastText:
    def get_sentence_vector(self, text: str) -> list[float]:
        return [float(len(text)), 1.0]


def test_worker_emits_independent_twelve_decimal_components_not_a_final_score() -> None:
    result = compare_titles(
        {"id": 1, "title": "Climate Change and Water", "content": "water climate"},
        [{"id": 2, "title": "Water Climate Change", "content": "water climate"}],
        FakeFastText(),
    )[0]

    assert set(result) == {
        "matched_research_id",
        "title_similarity_score",
        "content_similarity_score",
        "fasttext_score",
        "matched_terms",
        "contextual_analysis",
    }
    assert result["title_similarity_score"] == "1.000000000000"
    assert result["content_similarity_score"] == "1.000000000000"
    assert float(result["fasttext_score"]) > 0
    assert "final_similarity_score" not in result


def test_unavailable_content_has_a_title_component_but_no_fake_zero_content_score() -> (
    None
):
    result = compare_titles(
        {"id": 1, "title": "Climate Water"},
        [{"id": 2, "title": "Climate Water", "content": "unavailable is omitted"}],
        FakeFastText(),
    )[0]

    assert result["title_similarity_score"] == "1.000000000000"
    assert result["content_similarity_score"] is None


def test_public_query_uses_ready_content_only_and_keeps_fasttext_supporting_only() -> (
    None
):
    results = compare_query(
        "education artificial intelligence",
        [
            {
                "id": 2,
                "title": "Unrelated",
                "content": "education artificial intelligence",
            },
            {"id": 3, "title": "Unrelated"},
        ],
        None,
    )

    assert results[0]["content_similarity_score"] == "1.000000000000"
    assert results[1]["content_similarity_score"] is None
    assert all(result["fasttext_support_score"] is None for result in results)


def test_matched_terms_exclude_numeric_ordinals_and_symbol_noise() -> None:
    assert matched_terms(
        [
            "00",
            "1080",
            "2024",
            "1st",
            "2nd",
            "3rd",
            "21st",
            "2.5",
            "50%",
            "3,000",
            "____",
            "----",
            "++++",
            "//",
            "...",
            "===",
            "***",
            "___---",
            "/////",
            "",
            " ",
            "academic",
            "performance",
            "students",
            "research",
            "learning",
            "covid-19",
            "5g",
            "c++",
            "e-learning",
            "k-12",
            "r&d",
        ],
        [
            "00",
            "1080",
            "2024",
            "1st",
            "2nd",
            "3rd",
            "21st",
            "2.5",
            "50%",
            "3,000",
            "____",
            "----",
            "++++",
            "//",
            "...",
            "===",
            "***",
            "___---",
            "/////",
            "",
            " ",
            "academic",
            "performance",
            "students",
            "research",
            "learning",
            "covid-19",
            "5g",
            "c++",
            "e-learning",
            "k-12",
            "r&d",
        ],
    ) == [
        "5g",
        "academic",
        "c++",
        "covid-19",
        "e-learning",
        "k-12",
        "learning",
        "performance",
        "r&d",
        "research",
        "students",
    ]


def test_shared_term_filter_does_not_change_uploaded_content_scores_or_ranking() -> (
    None
):
    results = compare_query(
        "CHAPTER 1\n2024 03 1st climate water",
        [
            {
                "id": 2,
                "title": "Unrelated",
                "content": "CHAPTER 1\n2024 03 1st astronomy geology",
            },
            {
                "id": 3,
                "title": "Unrelated",
                "content": "CHAPTER 1\n2024 03 climate water",
            },
        ],
        None,
        uploaded_content=True,
    )

    assert results[0]["matched_research_id"] == 3
    assert "1st" not in results[0]["matched_terms"]
    assert results[0]["content_similarity_score"] != "0.000000000000"


def test_public_query_uses_metadata_only_when_title_has_no_match() -> None:
    result = compare_query(
        "Rivera",
        [{"id": 1, "title": "Coastal Mapping", "metadata": "Ada Rivera"}],
        None,
    )[0]

    assert result["title_similarity_score"] != "0.000000000000"
    assert result["matched_terms"] == ["rivera"]


def test_uploaded_content_preserves_ordinals_so_different_ordinals_are_not_false_hundreds() -> (
    None
):
    result = compare_query(
        "CHAPTER 1\nshared 1st finding",
        [{"id": 2, "title": "Candidate", "content": "CHAPTER 1\nshared 2nd finding"}],
        None,
        uploaded_content=True,
    )[0]

    assert 0 < float(result["content_similarity_score"]) < 1
    assert "1st" not in result["matched_terms"]


def test_content_display_terms_are_limited_by_utf8_bytes_without_changing_shared_terms() -> None:
    ascii_too_long = "a" * 101
    multibyte_valid = "界" * 33
    multibyte_too_long = "界" * 34

    assert matched_terms([ascii_too_long], [ascii_too_long]) == []
    assert matched_terms([multibyte_too_long], [multibyte_too_long]) == [multibyte_too_long]
    assert matched_terms([multibyte_valid], [multibyte_valid]) == [multibyte_valid]
    valid_terms = [f"word{index:02d}" for index in range(32)]
    assert (
        matched_terms([ascii_too_long, *valid_terms], [ascii_too_long, *valid_terms])
        == valid_terms
    )


def test_uploaded_content_ranks_exact_content_match_ahead_of_title_match() -> None:
    results = compare_query(
        "CHAPTER 1\nexact archived manuscript content",
        [
            {
                "id": 2,
                "title": "Exact Archived Manuscript Content",
                "content": "CHAPTER 1\ndifferent candidate body",
            },
            {
                "id": 3,
                "title": "Unrelated title",
                "content": "CHAPTER 1\nexact archived manuscript content",
            },
        ],
        None,
        uploaded_content=True,
    )

    assert [result["matched_research_id"] for result in results] == [3]
    assert results[0]["content_similarity_score"] == "1.000000000000"
    assert results[0]["title_similarity_score"] == "0.000000000000"
    assert results[0]["exact_content_match"] is True


def test_uploaded_content_keeps_exact_match_inside_tied_top_ten() -> None:
    upload = "CHAPTER 1\nalpha beta gamma"
    candidates = [
        {
            "id": candidate_id,
            "title": f"Candidate {candidate_id}",
            "content": "CHAPTER 1\ngamma beta alpha",
        }
        for candidate_id in range(1, 11)
    ]
    candidates.append({"id": 99, "title": "Exact", "content": upload})

    results = compare_query(upload, candidates, None, uploaded_content=True)

    assert len(results) == 10
    assert results[0]["matched_research_id"] == 99
    assert results[0]["exact_content_match"] is True


def test_uploaded_content_vocabulary_is_bounded_per_document_not_repository(
    monkeypatch,
) -> None:
    monkeypatch.setattr(engine_module, "_MAX_CONTENT_VOCABULARY", 4)

    results = compare_query(
        "CHAPTER 1\nalpha beta evidence",
        [
            {"id": 2, "title": "First", "content": "CHAPTER 1\nalpha gamma evidence"},
            {"id": 3, "title": "Second", "content": "CHAPTER 1\nbeta delta evidence"},
            {"id": 4, "title": "Third", "content": "CHAPTER 1\nalpha epsilon evidence"},
        ],
        None,
        uploaded_content=True,
    )

    assert {result["matched_research_id"] for result in results} == {2, 3, 4}


def test_shared_term_filter_keeps_title_and_content_scores_unchanged() -> None:
    query = "CHAPTER 1\nacademic performance students 2024"
    candidate = {
        "id": 2,
        "title": "Academic Performance",
        "content": "CHAPTER 1\nacademic performance students 2024",
    }
    result = compare_query(
        query,
        [candidate],
        None,
        uploaded_content=True,
    )[0]
    assert result["matched_terms"] == ["academic", "performance", "students"]
    assert result["title_similarity_score"] == "0.000000000000"
    assert result["content_similarity_score"] == "1.000000000000"


def test_uploaded_content_uses_fasttext_support() -> None:
    class RecordingFastText:
        def __init__(self) -> None:
            self.texts: list[str] = []

        def get_sentence_vector(self, text: str) -> list[float]:
            self.texts.append(text)
            return [float(len(text)), 1.0]

    model = RecordingFastText()
    result = compare_query(
            "CHAPTER 1\nclimate water sensor evidence",
            [{"id": 2, "title": "Unrelated", "content": "CHAPTER 1\nclimate water sensor evidence"}],
        model,
        uploaded_content=True,
    )[0]

    assert len(model.texts) == 2
    assert result["fasttext_support_score"] is not None
    assert result["content_checker_metadata"]["fasttext_availability"] == "available"


def test_uploaded_content_ignores_structural_and_template_only_overlap() -> None:
    query = """CHAPTER 1
THE PROBLEM AND ITS SCOPE
Background of the Study
This study aims to determine the following research questions."""
    candidate = {"id": 2, "title": "Template", "content": query}

    assert compare_query(query, [candidate], None, uploaded_content=True) == []


def test_uploaded_content_uses_repository_corpus_idf() -> None:
    query = "CHAPTER 1\nsolar irrigation moisture sensor calibration"
    candidates = [
        {"id": 2, "title": "Relevant", "content": "CHAPTER 1\nsolar irrigation moisture sensor threshold"},
        {"id": 3, "title": "Other", "content": "CHAPTER 1\npayroll compliance municipal audit"},
    ]

    results = compare_query(query, candidates, None, uploaded_content=True)

    assert results[0]["matched_research_id"] == 2
    assert float(results[0]["content_similarity_score"]) > 0.6


def test_uploaded_content_accounts_for_late_and_multiple_paragraphs() -> None:
    copied_one = "The calibrated moisture sensor activates irrigation when the measured threshold is reached."
    copied_two = "The controller records water delivery and transmits the complete observation to the dashboard."
    query = f"CHAPTER 1\n\nUnmatched opening paragraph with distinct payroll compliance terminology.\n\n{copied_one}\n\n{copied_two}"
    candidate = f"CHAPTER 1\n\nDifferent opening material about crop planning and field preparation.\n\n{copied_one}\n\n{copied_two}"

    result = compare_query(query, [{"id": 2, "title": "Candidate", "content": candidate}], None, uploaded_content=True)[0]
    metadata = result["content_checker_metadata"]

    assert metadata["accounted_uploaded_paragraphs"] == metadata["total_extracted_paragraphs"]
    assert metadata["eligible_uploaded_paragraphs"] == 3
    assert metadata["matched_uploaded_paragraphs"] == 2
    assert {match[0] for match in metadata["paragraph_matches"] if match[9] != "weak"} == {2, 3}
    assert metadata["matched_uploaded_paragraphs"] == 2


def test_uploaded_content_fasttext_contributes_to_paraphrase_and_is_deterministic() -> None:
    class SemanticFastText:
        def get_sentence_vector(self, text: str) -> list[float]:
            if "financial" in text or "economic" in text:
                return [1.0, 0.0]
            return [0.0, 1.0]

    query = "CHAPTER 1\n\nFinancial difficulties negatively affect students academic performance."
    candidate = "CHAPTER 1\n\nEconomic challenges reduce learners academic achievement significantly."
    first = compare_query(query, [{"id": 2, "title": "Candidate", "content": candidate}], SemanticFastText(), uploaded_content=True)
    second = compare_query(query, [{"id": 2, "title": "Candidate", "content": candidate}], SemanticFastText(), uploaded_content=True)

    assert first == second
    metadata = first[0]["content_checker_metadata"]
    assert metadata["fasttext_availability"] == "available"
    assert float(metadata["semantic_contribution"]) > 0
    assert metadata["paragraph_matches"][0][9] == "semantic"


def test_uploaded_content_semantic_evidence_is_not_labeled_partial() -> None:
    class SemanticFastText:
        def get_sentence_vector(self, text: str) -> list[float]:
            return [1.0, 0.0]

    result = compare_query(
        "CHAPTER 1\nFinancial hardship disrupts learner achievement substantially.",
        [{"id": 2, "title": "Candidate", "content": "CHAPTER 1\nEconomic pressure reduces student educational outcomes considerably."}],
        SemanticFastText(),
        uploaded_content=True,
    )[0]

    match = result["content_checker_metadata"]["paragraph_matches"][0]
    assert float(match[7]) == 1.0
    assert match[9] == "semantic"


def test_semantic_calibration_separates_paraphrase_from_unrelated() -> None:
    class CalibratedFastText:
        def get_sentence_vector(self, text: str) -> list[float]:
            if "financial" in text:
                return [1.0, 0.0]
            if "economic" in text:
                return [0.92, 0.392]
            return [0.7, 0.714]

    query = "CHAPTER 1\nFinancial hardship disrupts learner achievement and classroom participation."
    results = compare_query(query, [
        {"id": 2, "title": "Paraphrase", "content": "CHAPTER 1\nEconomic difficulties reduce student achievement and participation in class."},
        {"id": 3, "title": "Unrelated", "content": "CHAPTER 1\nOrganic fertilizer improves tomato yield under controlled irrigation."},
    ], CalibratedFastText(), uploaded_content=True)

    assert results[0]["matched_research_id"] == 2
    assert float(results[0]["content_checker_metadata"]["semantic_contribution"]) > 0.4
    assert [result["matched_research_id"] for result in results] == [2]


def test_structural_and_template_text_is_excluded_before_semantic_scoring() -> None:
    class RecordingFastText:
        def __init__(self) -> None:
            self.texts: list[str] = []

        def get_sentence_vector(self, text: str) -> list[float]:
            self.texts.append(text)
            return [1.0, 0.0]

    model = RecordingFastText()
    text = "CHAPTER 1\n\nBACKGROUND OF THE STUDY\n\nThis study aims to determine the following research questions.\n\nThe calibrated sensor records substantive moisture observations every minute."
    result = compare_query(text, [{"id": 2, "title": "Candidate", "content": text}], model, uploaded_content=True)[0]

    assert all("background of the study" not in value and "following research questions" not in value for value in model.texts)
    assert result["content_checker_metadata"]["eligible_uploaded_paragraphs"] == 1
    assert result["content_checker_metadata"]["accounted_uploaded_paragraphs"] == 4


def test_semantic_calibration_rejects_non_finite_vectors() -> None:
    class InvalidFastText:
        def get_sentence_vector(self, _text: str) -> list[float]:
            return [float("nan"), float("inf")]

    result = compare_query(
        "CHAPTER 1\nSubstantive irrigation evidence records calibrated moisture observations.",
        [{"id": 2, "title": "Candidate", "content": "CHAPTER 1\nSubstantive irrigation evidence records calibrated moisture observations."}],
        InvalidFastText(), uploaded_content=True,
    )[0]

    assert result["content_checker_metadata"]["semantic_contribution"] == "0.000000000000"
    assert "nan" not in json.dumps(result).lower()
    assert "infinity" not in json.dumps(result).lower()


def test_cli_loads_fasttext_once_for_uploaded_content(monkeypatch) -> None:
    class Stdin:
        def __init__(self, payload: str) -> None:
            self.buffer = BytesIO(payload.encode("utf-8"))

    model = FakeFastText()
    loads = []

    def loader() -> FakeFastText:
        loads.append(True)
        return model

    output = StringIO()
    monkeypatch.setattr(cli_module, "_optional_fasttext_model", loader)
    monkeypatch.setattr(
        cli_module,
        "sys",
        type(
            "System",
            (),
            {
                "stdin": Stdin(
                    json.dumps(
                        {
                            "uploaded_content": "CHAPTER 1\nshared substantive evidence body",
                            "candidates": [
                                {
                                    "id": 2,
                                    "title": "Candidate",
                                    "content": "CHAPTER 1\nshared substantive evidence body",
                                }
                            ],
                        }
                    )
                ),
                "stdout": output,
            },
        )(),
    )

    cli_module.main()

    assert loads == [True]
    assert json.loads(output.getvalue())["results"][0]["fasttext_support_score"] is not None


def test_cli_omits_stage_a_evidence_but_keeps_stage_b_passages(monkeypatch) -> None:
    class Stdin:
        def __init__(self, payload: str) -> None:
            self.buffer = BytesIO(payload.encode("utf-8"))

    passage = "Calibrated irrigation evidence records moisture outcomes across controlled field observations."
    paragraph = passage + " Additional measurements confirm the archived result."
    uploaded = "CHAPTER 1\n\n" + "\n\n".join([paragraph] * 300)
    candidates = [
        {"id": identifier, "title": f"Candidate {identifier}", "content": uploaded}
        for identifier in range(1, 41)
    ]

    def run(include_paragraph_matches: bool) -> tuple[str, dict]:
        output = StringIO()
        monkeypatch.setattr(cli_module, "_optional_fasttext_model", lambda: None)
        monkeypatch.setattr(
            cli_module,
            "sys",
            type("System", (), {
                "stdin": Stdin(json.dumps({
                    "uploaded_content": uploaded,
                    "include_paragraph_matches": include_paragraph_matches,
                    "candidates": candidates,
                })),
                "stdout": output,
            })(),
        )
        cli_module.main()
        return output.getvalue(), json.loads(output.getvalue())

    stage_a_output, stage_a = run(False)
    print(f"stage_a_bytes={len(stage_a_output.encode('utf-8'))}")
    assert len(stage_a_output.encode("utf-8")) < 2_097_152
    assert stage_a["results"][0]["matched_research_id"] == 1
    assert stage_a["results"][0]["content_checker_metadata"]["paragraph_matches"] == []

    _, stage_b = run(True)
    evidence = stage_b["results"][0]["content_checker_metadata"]["paragraph_matches"]
    assert evidence
    assert len(evidence[0]) == 10
    assert evidence[0][2] == len("CHAPTER 1\n\n")
    assert evidence[0][3] > evidence[0][2]


def test_preprocessing_and_score_precision_are_preserved() -> None:
    assert title_tokens("The AI in Education") == ["ai", "education"]
    assert preprocess_title("The AI & WATER-based Study: an Overview") == [
        "ai",
        "water",
        "based",
        "study",
        "overview",
    ]
    assert decimal_score(0.1234567890127) == "0.123456789013"


def test_preprocessing_keeps_unicode_and_removes_only_versioned_stopwords() -> None:
    assert title_tokens("The Café and Éducation Study") == [
        "café",
        "éducation",
        "study",
    ]
    assert title_tokens("the and with") == []


def test_preprocessing_removes_filipino_function_words_but_keeps_subject_terms() -> (
    None
):
    assert title_tokens("Ang Wika at Panitikan ng mga Mag-aaral sa Paaralan") == [
        "wika",
        "panitikan",
        "mag",
        "aaral",
        "paaralan",
    ]
    assert title_tokens("ang at ay mga ng sa upang") == []


def test_ranking_uses_title_then_candidate_identifier_when_components_tie() -> None:
    results = compare_query(
        "climate water",
        [
            {"id": 9, "title": "Water Climate"},
            {"id": 2, "title": "Climate Water"},
        ],
        None,
    )

    assert [result["matched_research_id"] for result in results] == [2, 9]
    assert all(result["content_similarity_score"] is None for result in results)


def test_empty_candidates_and_stopword_only_text_do_not_create_fake_scores() -> None:
    assert compare_query("the and", [], None) == []
    result = compare_query("the and", [{"id": 2, "title": "the and"}], None)[0]
    assert result["title_similarity_score"] == "0.000000000000"
    assert result["content_similarity_score"] is None


def test_fasttext_support_is_not_used_for_official_tfidf_component_ranking() -> None:
    results = compare_query(
        "climate water",
        [
            {"id": 2, "title": "climate water"},
            {"id": 3, "title": "unrelated"},
        ],
        FakeFastText(),
    )

    assert [result["matched_research_id"] for result in results] == [2, 3]
    assert results[0]["fasttext_support_score"] is not None
    assert "overall_similarity_score" not in results[0]


def test_cli_accepts_missing_content_for_a_title_only_safeguard(monkeypatch) -> None:
    monkeypatch.delenv("SIMILARITY_FASTTEXT_MODEL_PATH", raising=False)
    monkeypatch.delenv("SIMILARITY_FASTTEXT_MODEL_SHA256", raising=False)
    cli = Path(__file__).resolve().parents[1] / "cli.py"
    completed = subprocess.run(
        [sys.executable, str(cli)],
        input=json.dumps(
            {
                "source": {"id": 1, "title": "Source"},
                "candidates": [{"id": 2, "title": "Candidate"}],
            }
        ),
        capture_output=True,
        text=True,
        check=False,
    )

    assert completed.returncode == 0
    result = json.loads(completed.stdout)["results"][0]
    assert result["fasttext_score"] is None
    assert result["contextual_analysis"] == "FastText supporting context unavailable."


def test_cli_rejects_duplicate_identifiers_and_unexpected_protocol_keys() -> None:
    cli = Path(__file__).resolve().parents[1] / "cli.py"
    for payload in (
        {
            "query": "climate",
            "candidates": [{"id": 2, "title": "one"}, {"id": 2, "title": "two"}],
        },
        {"query": "climate", "candidates": [], "unexpected": True},
    ):
        completed = subprocess.run(
            [sys.executable, str(cli)],
            input=json.dumps(payload),
            capture_output=True,
            text=True,
            check=False,
        )

        assert completed.returncode == 2
        assert json.loads(completed.stdout) == {"error": {"code": "INVALID_INPUT"}}


def test_cli_keeps_typed_queries_bounded_and_accepts_uploaded_content() -> None:
    cli = Path(__file__).resolve().parents[1] / "cli.py"
    environment = os.environ | {"SIMILARITY_MAXIMUM_CONTENT_CHARACTERS": "100"}

    accepted = subprocess.run(
        [sys.executable, str(cli)],
        input=json.dumps(
            {
                "uploaded_content": "CHAPTER 1\nalpha beta gamma",
                "candidates": [
                    {"id": 2, "title": "Candidate", "content": "CHAPTER 1\nalpha beta gamma"}
                ],
            }
        ),
        capture_output=True,
        text=True,
        check=False,
        env=environment,
    )
    assert accepted.returncode == 0
    assert (
        json.loads(accepted.stdout)["results"][0]["content_similarity_score"]
        == "1.000000000000"
    )

    numeric_only = subprocess.run(
        [sys.executable, str(cli)],
        input=json.dumps(
            {
                "uploaded_content": "CHAPTER 1\n2024 03 climate",
                "candidates": [
                    {
                        "id": 2,
                        "title": "2024 climate",
                        "content": "CHAPTER 1\n2024 03 astronomy",
                    }
                ],
            }
        ),
        capture_output=True,
        text=True,
        check=False,
    )
    assert numeric_only.returncode == 0
    assert json.loads(numeric_only.stdout)["results"] == []

    for payload in (
        {"query": "x" * 201, "candidates": []},
        {"uploaded_content": "CHAPTER 1\n" + "x" * 101, "candidates": []},
        {"uploaded_content": "valid", "query": "also present", "candidates": []},
    ):
        rejected = subprocess.run(
            [sys.executable, str(cli)],
            input=json.dumps(payload),
            capture_output=True,
            text=True,
            check=False,
            env=environment,
        )
        assert rejected.returncode == 2
        assert json.loads(rejected.stdout) == {"error": {"code": "INVALID_INPUT"}}


def test_cli_preserves_uploaded_scope_and_capacity_error_codes() -> None:
    cli = Path(__file__).resolve().parents[1] / "cli.py"
    scope = subprocess.run(
        [sys.executable, str(cli)],
        input=json.dumps({"uploaded_content": "No chapter heading", "candidates": []}),
        capture_output=True,
        text=True,
        check=False,
    )
    assert scope.returncode == 2
    assert json.loads(scope.stdout) == {"error": {"code": "CHAPTER_ONE_NOT_FOUND"}}

    capacity = subprocess.run(
        [sys.executable, str(cli)],
        input=json.dumps(
            {
                    "uploaded_content": "CHAPTER 1\nalpha beta gamma",
                "candidates": [
                    {"id": 2, "title": "One", "content": "CHAPTER 1\nOne"},
                    {"id": 3, "title": "Two", "content": "CHAPTER 1\nTwo"},
                ],
            }
        ),
        capture_output=True,
        text=True,
        check=False,
        env=os.environ | {"SIMILARITY_MAXIMUM_CANDIDATES": "1"},
    )
    assert capacity.returncode == 3
    assert json.loads(capacity.stdout) == {"error": {"code": "CAPACITY_EXCEEDED"}}

    invalid_scope = subprocess.run(
        [sys.executable, str(cli)],
        input=json.dumps(
                {
                    "uploaded_content": "CHAPTER 1\nalpha beta gamma",
                "candidates": [
                        {"id": 2, "title": "Invalid", "content": "No chapter heading"},
                        {"id": 3, "title": "Valid", "content": "CHAPTER 1\nalpha beta gamma"},
                ],
            }
        ),
        capture_output=True,
        text=True,
        check=False,
        env=os.environ | {"SIMILARITY_MAXIMUM_CANDIDATES": "2"},
    )
    assert invalid_scope.returncode == 0
    assert [
        result["matched_research_id"]
        for result in json.loads(invalid_scope.stdout)["results"]
    ] == [3]


def test_cli_enforces_the_default_uploaded_content_character_boundary() -> None:
    cli = Path(__file__).resolve().parents[1] / "cli.py"

    for length, expected_code in ((1_000_000, 0), (1_000_001, 2)):
        content = ("ab " * ((length // 3) + 1))[: length - 10]
        completed = subprocess.run(
            [sys.executable, str(cli)],
            input=json.dumps(
                {
                    "uploaded_content": "CHAPTER 1\n" + content,
                    "candidates": [],
                }
            ),
            capture_output=True,
            text=True,
            check=False,
        )
        assert completed.returncode == expected_code
        if expected_code == 0:
            assert json.loads(completed.stdout) == {"results": []}
        else:
            assert json.loads(completed.stdout) == {"error": {"code": "INVALID_INPUT"}}


def test_uploaded_content_golden_parity_keeps_complete_text_after_chapters() -> (
    None
):
    upload = "Cover\r\nCHAPTER I: Introduction\r\nAlpha findings.\r\nCHAPTER 2\r\nBeta evidence.\r\nREFERENCES\r\nUpload source"
    candidate = "Different front\nCHAPTER 1: INTRODUCTION\n alpha findings.\nCHAPTER II\n beta evidence.\nAPPENDIX\nCandidate source"

    result = compare_query(
        upload,
        [{"id": 2, "title": "Candidate", "content": candidate}],
        FakeFastText(),
        uploaded_content=True,
    )[0]

    assert 0 < float(result["content_similarity_score"]) < 1
    assert result["fasttext_support_score"] is not None
    assert result["matched_terms"] == [
        "alpha",
        "beta",
        "evidence",
        "findings",
        "source",
    ]


def test_uploaded_content_matches_line_preserving_and_flattened_extractions() -> None:
    line_preserving = (
        "CHAPTER 1\nIntroduction body\nCHAPTER 2\nMethods body\n"
        "CHAPTER 3\nResults body\nREFERENCES\nSource list\nAPPENDIX A\nCode listing"
    )
    flattened = (
        "Chapter 1 Introduction body Chapter 2 Methods body Chapter 3 Results body "
        "REFERENCES Source list APPENDIX A Code listing"
    )

    result = compare_query(
        line_preserving,
        [{"id": 375, "title": "ADMS", "content": flattened}],
        None,
        uploaded_content=True,
    )[0]

    assert float(result["content_similarity_score"]) > 0.5


def test_uploaded_content_ignores_chapter_like_back_matter_headings() -> None:
    manuscript = (
        "CHAPTER 1\nOpening body\nCHAPTER 2\nMethods\nREFERENCES\n"
        "Chapter 1 Introduction to an unrelated book"
    )

    results = compare_query(
        manuscript,
        [{"id": 2, "title": "Candidate", "content": manuscript}],
        None,
        uploaded_content=True,
    )

    assert results[0]["content_similarity_score"] == "1.000000000000"


def test_uploaded_content_ignores_toc_appendix_heading_before_real_chapter_one() -> None:
    manuscript = (
        "TABLE OF CONTENTS\nAppendix Page\nChapter 1\nIntroduction\n"
        "Chapter 2\nReview\nChapter 3\nMethods\nChapter 4\nCost\n"
        "Chapter 5\nResults\nREFERENCES\nSources"
    )

    results = compare_query(
        manuscript,
        [{"id": 2, "title": "Candidate", "content": manuscript}],
        None,
        uploaded_content=True,
    )

    assert results == []


def test_uploaded_content_accepts_tsapter_headings() -> None:
    manuscript = (
        "TALAAN NG NILALAMAN\nTSAPTER I\nPanimula\nTSAPTER II\n"
        "Kaugnay na Literatura\nTSAPTER III\nPamamaraan\nTSAPTER IV\n"
        "Resulta at Talakayan\nTSAPTER V\nKonklusyon at Rekomendasyon"
    )

    result = compare_query(
        manuscript,
        [{"id": 2, "title": "Filipino BEED", "content": manuscript}],
        None,
        uploaded_content=True,
    )[0]

    assert result["content_similarity_score"] == "1.000000000000"
    assert result["exact_content_match"] is True


def test_uploaded_content_ignores_chapter_numbered_prose_after_heading() -> None:
    manuscript = (
        "Chapter 1\nTHE PROBLEM AND ITS SCOPE\nOpening body\n"
        "Chapter 2\nRESULTS AND DISCUSSION\n"
        "Chapter 2 presents the information collected from the survey conducted.\n"
        "Findings body\nChapter 3\nSUMMARY OF FINDINGS\nFinal body"
    )

    result = compare_query(
        manuscript,
        [{"id": 2, "title": "Candidate", "content": manuscript}],
        None,
        uploaded_content=True,
    )[0]

    assert result["content_similarity_score"] == "1.000000000000"


def test_uploaded_content_accepts_repeated_later_tsapter_heading() -> None:
    manuscript = (
        "Tsapter 1\nSAKLAW AT SULIRANIN\nOpening body\n"
        "Tsapter 2\nPRESENTASYON NG DATOS\nFindings body\n"
        "Tsapter 3\nBUOD AT KONKLUSYON\nFinal body\nTsapter 3\nAppendix copy"
    )

    scope = engine_module._uploaded_content_scope(manuscript)

    assert scope.last_chapter == 3


def test_uploaded_content_accepts_verified_chpter_typo() -> None:
    manuscript = (
        "Chpter 1\nSAKLAW AT SULIRANIN\nOpening body\n"
        "Tsapter 2\nPRESENTASYON NG DATOS\nFindings body\n"
        "Tsapter 3\nBUOD AT KONKLUSYON\nFinal body"
    )

    assert engine_module._uploaded_content_scope(manuscript).last_chapter == 3


def test_uploaded_content_infers_first_section_before_tsapter_two() -> None:
    manuscript = (
        "SAKLAW AT SULIRANIN\nOpening body\n"
        "Tsapter 2\nPRESENTASYON NG DATOS\nFindings body\n"
        "Tsapter 3\nBUOD AT KONKLUSYON\nFinal body"
    )

    scope = engine_module._uploaded_content_scope(manuscript)

    assert scope.last_chapter == 3
    assert scope.text.startswith("CHAPTER 1\nSAKLAW AT SULIRANIN")


def test_uploaded_content_changed_body_is_not_a_false_hundred_percent_match() -> None:
    result = compare_query(
        "CHAPTER 1\nAlpha findings\nCHAPTER 2\nGamma evidence",
        [
            {
                "id": 2,
                "title": "Candidate",
                "content": "CHAPTER 1\nAlpha findings\nCHAPTER 2\nBeta evidence",
            }
        ],
        None,
        uploaded_content=True,
    )[0]

    assert 0 < float(result["content_similarity_score"]) < 1


def test_uploaded_content_preserves_calculated_cosine_for_reordered_terms() -> (
    None
):
    result = compare_query(
        "CHAPTER 1\nAlpha beta gamma",
        [
            {
                "id": 2,
                "title": "Candidate",
                "content": "CHAPTER 1\nGamma beta alpha",
            }
        ],
        None,
        uploaded_content=True,
    )[0]

    assert result["content_similarity_score"] == "1.000000000000"


def test_uploaded_content_keeps_chapters_after_five() -> None:
    result = compare_query(
        "CHAPTER 1\nResearch climate 2024\nCHAPTER 6\nExcluded unique sixterm",
        [
            {
                "id": 2,
                "title": "Candidate",
                "content": "CHAPTER 1\nResearch climate 1080\nCHAPTER 6\nDifferent sixterm",
            }
        ],
        None,
        uploaded_content=True,
    )[0]

    assert 0 < float(result["content_similarity_score"]) < 1
    assert result["matched_terms"] == ["climate", "research", "sixterm"]


def test_flattened_scope_does_not_treat_lowercase_prose_as_back_matter() -> None:
    result = compare_query(
        "CHAPTER 1 INTRODUCTION this study references shared evidence and an appendix note",
        [
            {
                "id": 2,
                "title": "Candidate",
                "content": "CHAPTER 1 INTRODUCTION different text references shared evidence and an appendix note",
            }
        ],
        None,
        uploaded_content=True,
    )[0]

    assert "evidence" in result["matched_terms"]


def test_uploaded_content_keeps_back_matter_without_silent_truncation() -> None:
    result = compare_query(
        "ChApTeR 1\nUploadonly\nChApTeR 6\nSharedsix\nReFeReNcEs\nSharedreferences\nApPeNdIx\nSharedappendix",
        [
            {
                "id": 2,
                "title": "Candidate",
                "content": "cHaPtEr 1\nCandidateonly\nChApTeR 6\nSharedsix\nrEfErEnCeS\nSharedreferences\naPpEnDiCeS\nSharedappendix",
            }
        ],
        None,
        uploaded_content=True,
    )

    assert result == []


def test_uploaded_content_uses_flattened_candidate_scope_fallback() -> None:
    result = compare_query(
        "CHAPTER 1\nExact body\nCHAPTER 2\nResults",
        [
            {
                "id": 361,
                "title": "Folder",
                "content": "Cover 1 Chapter 1 INTRODUCTION Exact body 2 PRESENTATION, ANALYSIS, AND INTERPRETATION OF DATA Results",
            }
        ],
        None,
        uploaded_content=True,
    )[0]

    assert float(result["content_similarity_score"]) > 0


def test_uploaded_content_uses_flattened_upload_scope_fallback() -> None:
    result = compare_query(
        "Cover 1 Chapter 1 INTRODUCTION Exact body 2 PRESENTATION, ANALYSIS, AND INTERPRETATION OF DATA Results",
        [
            {
                "id": 361,
                "title": "Folder",
                "content": "CHAPTER 1\nExact body\nCHAPTER 2\nResults",
            }
        ],
        None,
        uploaded_content=True,
    )[0]

    assert float(result["content_similarity_score"]) > 0


@pytest.mark.parametrize(
    "text",
    [
        "Chapter 1\nINTRODUCTION\nBody",
        "CHAPTER 1\nINTRODUCTION\nBody",
        "Chapter\u00a01\nINTRODUCTION\nBody",
        "Chapter     1\nINTRODUCTION\nBody",
        "Chapter\n1\nINTRODUCTION\nBody",
        "Chapter\f1\nINTRODUCTION\nBody",
        "Chapter 1 INTRODUCTION Body",
        "Chapter One\nINTRODUCTION\nBody",
        "Kabanata 1\nPANIMULA\nBody",
        "Kabanata Uno\nPANIMULA\nBody",
        "Tsapter I\nPANIMULA\nBody",
        "Chpter 1\nINTRODUCTION\nBody",
    ],
)
def test_uploaded_content_accepts_normalized_chapter_one_variants(text: str) -> None:
    assert engine_module.uploaded_content_scope_diagnostic(text)["chapters"][0] == 1


def test_uploaded_content_prefers_real_body_after_toc_chapter_one() -> None:
    text = (
        "TABLE OF CONTENTS\nChapter 1 Introduction 1\nChapter 2 Methods 10\n"
        "Chapter 1\nINTRODUCTION\nReal manuscript body\nChapter 2\nMETHODS\nBody"
    )
    scope = engine_module._uploaded_content_scope(text)
    assert scope.text.startswith("CHAPTER 1")
    assert "Real manuscript body" in scope.text


@pytest.mark.parametrize("family", ["Chapter", "Kabanata", "Tsapter", "Chpter"])
def test_uploaded_content_accepts_full_toc_before_repeated_body(family: str) -> None:
    toc = "\n".join(f"{family} {number} Title {number}" for number in range(1, 6))
    body = "\n".join(
        f"{family} {number}\n{'INTRODUCTION' if number == 1 else f'BODY {number}'}\nReadable content {number}"
        for number in range(1, 6)
    )
    text = f"TABLE OF CONTENTS\n{toc}\n{body}"

    diagnostic = engine_module.uploaded_content_scope_diagnostic(text, False)

    assert diagnostic["chapters"] == [1, 2, 3, 4, 5]


def test_uploaded_content_accepts_sparse_toc_and_mixed_heading_format() -> None:
    text = (
        "Table of Contents\nChapter One Introduction 1\n"
        "cHaPtEr\nONE\nINTRODUCTION\nReadable body\n"
        "CHAPTER\u00a0 2\nMETHODS\nReadable methods\n"
        "Chapter   3\nRESULTS\nReadable results"
    )

    assert engine_module.uploaded_content_scope_diagnostic(text, False)["chapters"] == [1, 2, 3]


def test_uploaded_content_ignores_chapter_reference_after_back_matter_boundary() -> None:
    text = (
        "CHAPTER 1\nINTRODUCTION\nReadable body\nCHAPTER 2\nMETHODS\nReadable methods\n"
        "CURRICULUM VITAE\nChapter 1\nPrevious publication heading"
    )

    assert engine_module.uploaded_content_scope_diagnostic(text, False)["chapters"] == [1, 2]


def test_uploaded_content_rejects_line_start_prose() -> None:
    with pytest.raises(engine_module.InvalidUploadedContentScope) as error:
        engine_module.uploaded_content_scope_diagnostic(
            "Chapter 1 explains the model.\nThe discussion continues here."
        )
    assert error.value.reason == "chapter_one_not_found"


def test_relaxed_scope_still_validates_order_and_content() -> None:
    with pytest.raises(engine_module.InvalidUploadedContentScope) as order_error:
        engine_module.uploaded_content_scope_diagnostic(
            "CHAPTER 3\nResults\nCHAPTER 2\nMethods", False
        )
    assert order_error.value.reason == "chapter_order_invalid"

    with pytest.raises(engine_module.InvalidUploadedContentScope) as empty_error:
        engine_module.uploaded_content_scope_diagnostic("CHAPTER 2", False)
    assert empty_error.value.reason == "chapter_scope_empty"

    with pytest.raises(engine_module.InvalidUploadedContentScope) as repeated_error:
        engine_module.uploaded_content_scope_diagnostic(
            "CHAPTER 2\nMethods\nCHAPTER 3\nResults\nCHAPTER 2\nAppendix copy", False
        )
    assert repeated_error.value.reason == "chapter_order_invalid"


@pytest.mark.parametrize(
    ("text", "reason"),
    [
        ("This is discussed in chapter 1 of the reference book.", "chapter_one_not_found"),
        ("CHAPTER 2\nMethods\nCHAPTER 1\nIntroduction\nBody", "chapter_order_invalid"),
        ("CHAPTER 1", "chapter_scope_empty"),
        ("TABLE OF CONTENTS\nChapter 1 Introduction 1\nChapter 2 Methods 10", "chapter_one_not_found"),
    ],
)
def test_uploaded_content_rejects_unsafe_or_invalid_scope(text: str, reason: str) -> None:
    with pytest.raises(engine_module.InvalidUploadedContentScope) as error:
        engine_module.uploaded_content_scope_diagnostic(text)
    assert error.value.reason == reason


def test_uploaded_content_rejects_a_missing_or_out_of_order_chapter_one_scope() -> None:
    for text in (
        "Abstract only",
        "CHAPTER 2\nMethods",
        "CHAPTER 1\nIntro\nCHAPTER 3\nResults\nCHAPTER 2\nMethods",
    ):
        try:
            compare_query(text, [], None, uploaded_content=True)
        except InvalidWorkerInput:
            continue
        raise AssertionError("invalid uploaded chapter scope was accepted")


def test_uploaded_content_returns_only_the_positive_top_ten_by_score_then_identifier() -> (
    None
):
    candidates = [
        {
            "id": identifier,
            "title": f"Candidate {identifier}",
            "content": "CHAPTER 1\nshared body",
        }
        for identifier in range(1_000, 0, -1)
    ]
    completed = subprocess.run(
        [sys.executable, str(Path(__file__).resolve().parents[1] / "cli.py")],
        input=json.dumps(
            {"uploaded_content": "CHAPTER 1\nshared body", "candidates": candidates}
        ),
        capture_output=True,
        text=True,
        check=False,
    )
    assert completed.returncode == 0
    results = json.loads(completed.stdout)["results"]

    assert [result["matched_research_id"] for result in results] == list(range(1, 11))


def test_uploaded_content_omits_positive_scores_that_render_as_zero(monkeypatch) -> None:
    original_decimal_score = engine_module.decimal_score

    assert original_decimal_score(1e-13) == "0.000000000000"

    query = "CHAPTER 1\nshared body"
    candidates = [
        {
            "id": 2,
            "title": "Candidate",
            "content": "CHAPTER 1\ndifferent body",
        }
    ]

    baseline = compare_query(
        query,
        candidates,
        None,
        uploaded_content=True,
    )

    assert len(baseline) == 1
    assert float(baseline[0]["content_similarity_score"]) > 0

    monkeypatch.setattr(
        engine_module,
        "decimal_score",
        lambda *_args: "0.000000000000",
    )

    results = compare_query(
        query,
        candidates,
        None,
        uploaded_content=True,
    )

    assert results == []
def test_uploaded_content_applies_the_reference_scoped_corpus_capacity_limit(monkeypatch) -> None:
    monkeypatch.setattr(engine_module, "_MAX_CONTENT_CORPUS_CHARACTERS", 50_000)
    result = compare_query(
        "CHAPTER 1\n" + ("large upload text " * 1_000),
        [
            {
                "id": 2,
                "title": "Candidate",
                "content": "Large cover " * 1_000
                + "\nCHAPTER 1\nLarge candidate body\nREFERENCES\nIgnored source",
            },
            {
                "id": 3,
                "title": "Invalid scope",
                "content": "Unscoped text " * 100,
            },
        ],
        None,
        uploaded_content=True,
    )

    assert [item["matched_research_id"] for item in result] == [2]

    monkeypatch.setattr(engine_module, "_MAX_CONTENT_CORPUS_CHARACTERS", 20)
    try:
        compare_query(
            "CHAPTER 1\nShared body",
            [{"id": 2, "title": "Candidate", "content": "CHAPTER 1\nShared candidate body"}],
            None,
            uploaded_content=True,
        )
    except engine_module.SimilarityCapacityExceeded:
        return
    raise AssertionError("oversized scoped corpus was accepted")


def test_uploaded_content_skips_invalid_candidates() -> None:
    result = compare_query(
        "CHAPTER 1\nShared body",
        [
            {"id": 2, "title": "Invalid", "content": "No chapter heading"},
            {"id": 3, "title": "Comparable", "content": "CHAPTER 1\nShared body"},
        ],
        None,
        uploaded_content=True,
    )

    assert [item["matched_research_id"] for item in result] == [3]


def test_uploaded_content_rejects_token_and_vocabulary_capacity_before_scoring(
    monkeypatch,
) -> None:
    monkeypatch.setattr(engine_module, "_MAX_CONTENT_VOCABULARY", 1)
    try:
        compare_query(
            "CHAPTER 1\nalpha beta",
            [{"id": 2, "title": "Candidate", "content": "CHAPTER 1\nalpha beta"}],
            None,
            uploaded_content=True,
        )
    except engine_module.SimilarityCapacityExceeded:
        return
    raise AssertionError("oversized vocabulary was accepted")
def test_content_paragraphs_preserve_utf16_offsets() -> None:
    samples = [
        "CHAPTER 1\n\nStudent learning outcomes 😀.\n\nResearch findings.",
        "CHAPTER 1\r\n\r\nCafé research 📚.\r\n\r\nEducational development.",
        "  Student learning 😀  \n   \n  Research methodology 📖  ",
        "First paragraph 😀\nSecond paragraph 📚\nThird paragraph",
    ]

    for text in samples:
        paragraphs = engine_module._content_paragraphs(text)
        encoded = text.encode("utf-16-le")

        assert paragraphs

        for paragraph in paragraphs:
            start = paragraph["start_offset"]
            end = paragraph["end_offset"]

            extracted = encoded[start * 2:end * 2].decode("utf-16-le")

            assert extracted == paragraph["text"]
            assert start <= end

def test_uploaded_content_keeps_duplicate_first_paragraphs_candidate_specific() -> None:
    shared = "This study examines institutional research methodology."

    matching = (
        "Digital literacy improves student academic performance "
        "through technology integration and educational innovation."
    )

    unrelated = (
        "Marine biodiversity includes coral ecosystems "
        "and coastal wildlife conservation."
    )

    query = "CHAPTER 1\n\n" + matching

    candidates = [
        {
            "id": 1,
            "title": "Unrelated research",
            "content": "CHAPTER 1\n\n" + shared + "\n\n" + unrelated,
        },
        {
            "id": 2,
            "title": "Matching research",
            "content": "CHAPTER 1\n\n" + shared + "\n\n" + matching,
        },
    ]

    results = compare_query(
        query,
        candidates,
        None,
        uploaded_content=True,
    )

    assert results
    assert results[0]["matched_research_id"] == 2
    assert float(results[0]["content_similarity_score"]) >= 0.99
