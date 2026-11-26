"""Bounded localhost similarity worker that reuses one loaded FastText model."""

from __future__ import annotations

import hashlib
import json
import os
import secrets
import signal
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any

import fasttext

from repository_vector_cache import RepositoryVectorCache
from cli import MAX_INPUT_BYTES, _uploaded_content_payload
from engine import (
    InvalidUploadedContentScope,
    InvalidWorkerInput,
    SimilarityCapacityExceeded,
    SimilarityDeadlineExceeded,
    compare_query,
)


EXPECTED_SHA256 = os.environ.get("SIMILARITY_FASTTEXT_MODEL_SHA256", "")
MODEL_PATH = Path(os.environ["SIMILARITY_FASTTEXT_MODEL_PATH"])
TOKEN = os.environ["SIMILARITY_PERSISTENT_WORKER_TOKEN"]


def _sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as model_file:
        for block in iter(lambda: model_file.read(8 * 1024 * 1024), b""):
            digest.update(block)
    return digest.hexdigest()


MODEL_SHA256 = _sha256(MODEL_PATH)
if EXPECTED_SHA256 and not secrets.compare_digest(MODEL_SHA256, EXPECTED_SHA256):
    raise RuntimeError("FastText model checksum mismatch.")
LOAD_STARTED = time.perf_counter()
MODEL = fasttext.load_model(str(MODEL_PATH))
MODEL_LOAD_SECONDS = time.perf_counter() - LOAD_STARTED
INITIALIZATION_COUNT = 1
LAST_REQUEST_METRICS: dict[str, Any] = {}
COMPARISON_LOCK = threading.Lock()

REQUEST_DEADLINE_SECONDS = max(
    1,
    int(os.environ.get(
        "SIMILARITY_WORKER_DEADLINE_SECONDS", "165"
    )),
)


REPOSITORY_VECTOR_CACHE = RepositoryVectorCache(
    maximum=int(
        os.environ.get(
            "SIMILARITY_REPOSITORY_VECTOR_CACHE_SIZE", "10000"
        )
    ),
    model_sha256=MODEL_SHA256,
    dimension=int(MODEL.get_dimension()),
    disk_path=os.environ.get(
        "SIMILARITY_REPOSITORY_VECTOR_CACHE_PATH"
    ),
    disk_maximum=int(
        os.environ.get(
            "SIMILARITY_REPOSITORY_VECTOR_DISK_CACHE_SIZE", "500000"
        )
    ),
)
SEMANTIC_CALIBRATION = json.loads(os.environ.get("SIMILARITY_CONTENT_SEMANTIC_CALIBRATION", "{}"))


class Handler(BaseHTTPRequestHandler):
    server_version = "ResearchNAVSimilarity/1"

    def log_message(self, format: str, *args: Any) -> None:
        return

    def _respond(self, status: int, payload: dict[str, Any]) -> None:
        encoded = json.dumps(
            payload, ensure_ascii=False, separators=(",", ":")
        ).encode()

        try:
            self.send_response(status)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(encoded)))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(encoded)
        except (BrokenPipeError, ConnectionResetError, TimeoutError):
            self.close_connection = True

    def do_GET(self) -> None:
        if self.headers.get("Authorization") != f"Bearer {TOKEN}":
            self._respond(404, {"error": {"code": "NOT_FOUND"}})
            return
        if self.path == "/metrics":
            self._respond(200, {
                "worker_pid": os.getpid(), "model_sha256": MODEL_SHA256,
                "last_request": LAST_REQUEST_METRICS,
                "repository_vector_cache": {
                    "entries": len(REPOSITORY_VECTOR_CACHE.values),
                    "hits": REPOSITORY_VECTOR_CACHE.hits,
                    "misses": REPOSITORY_VECTOR_CACHE.misses,
                    "memory_hits": REPOSITORY_VECTOR_CACHE.memory_hits,
                    "disk_hits": REPOSITORY_VECTOR_CACHE.disk_hits,
                    "disk_errors": REPOSITORY_VECTOR_CACHE.disk_errors,
                    "disk_enabled": REPOSITORY_VECTOR_CACHE.connection is not None,
                },
            })
            return
        if self.path != "/ready":
            self._respond(404, {"error": {"code": "NOT_FOUND"}})
            return
        self._respond(200, {
            "status": "ready", "fasttext_availability": "available", "pid": os.getpid(), "model_sha256": MODEL_SHA256,
            "dimension": MODEL.get_dimension(), "vocabulary_size": len(MODEL.get_words()),
            "model_load_seconds": round(MODEL_LOAD_SECONDS, 6), "initialization_count": INITIALIZATION_COUNT,
        })

    def do_POST(self) -> None:
        global LAST_REQUEST_METRICS
        if self.path != "/uploaded-content" or self.headers.get("Authorization") != f"Bearer {TOKEN}":
            self._respond(404, {"error": {"code": "NOT_FOUND"}})
            return

        if not COMPARISON_LOCK.acquire(blocking=False):
            self.close_connection = True
            self._respond(503, {"error": {"code": "WORKER_BUSY"}})
            return

        try:
            request_started = time.perf_counter()
            request_budget = REQUEST_DEADLINE_SECONDS
            requested_budget = self.headers.get(
                "X-Content-Checker-Budget-Milliseconds"
            )

            if requested_budget is not None:
                try:
                    requested_ms = int(requested_budget)
                except ValueError:
                    requested_ms = 0

                if requested_ms < 1:
                    self.close_connection = True
                    self._respond(
                        400,
                        {"error": {"code": "INVALID_REQUEST_BUDGET"}},
                    )
                    return

                request_budget = min(
                    request_budget,
                    min(requested_ms, 165000) / 1000.0,
                )

            deadline = request_started + request_budget

            def check_deadline():
                if time.perf_counter() >= deadline:
                    raise SimilarityDeadlineExceeded(
                        "Comparison deadline exceeded."
                    )

            self.connection.settimeout(request_budget)
            length = int(self.headers.get("Content-Length", "0"))
            if length < 1 or length > MAX_INPUT_BYTES:
                raise InvalidWorkerInput("Invalid request size.")
            raw = self.rfile.read(length).decode("utf-8")
            parsing_finished = time.perf_counter()
            query, candidates = _uploaded_content_payload(raw)
            include_paragraph_matches = json.loads(raw).get("include_paragraph_matches", True)
            check_deadline()
            scoring_started = time.perf_counter()
            results = compare_query(
                query, candidates, MODEL, uploaded_content=True,
                repository_vector_cache=REPOSITORY_VECTOR_CACHE,
                semantic_calibration=SEMANTIC_CALIBRATION,
                deadline_check=check_deadline,
            )
            check_deadline()
            if not include_paragraph_matches:
                for result in results:
                    result["content_checker_metadata"]["paragraph_matches"] = []
            scoring_finished = time.perf_counter()
            payload = {
                "results": results, "worker_pid": os.getpid(), "model_sha256": MODEL_SHA256,
            }
            serialization_started = time.perf_counter()
            encoded = json.dumps(payload, ensure_ascii=False, separators=(",", ":")).encode()
            check_deadline()
            serialization_finished = time.perf_counter()
            LAST_REQUEST_METRICS = {
                "request_parse_seconds": round(parsing_finished - request_started, 6),
                "payload_validation_seconds": round(scoring_started - parsing_finished, 6),
                "scoring_seconds": round(scoring_finished - scoring_started, 6),
                "serialization_seconds": round(serialization_finished - serialization_started, 6),
                "total_seconds": round(serialization_finished - request_started, 6),
                "request_bytes": length,
                "candidate_count": len(candidates),
                "calibration_version": SEMANTIC_CALIBRATION.get("version"),
                "semantic_negative_baseline": SEMANTIC_CALIBRATION.get("negative_baseline"),
                "result_diagnostics": [
                    {
                        "candidate_id": result["matched_research_id"],
                        "lexical_contribution": result["content_checker_metadata"]["lexical_contribution"],
                        "raw_semantic_cosine_maximum": result["content_checker_metadata"].get("raw_semantic_cosine_maximum"),
                        "calibrated_semantic_contribution": result["content_checker_metadata"]["semantic_contribution"],
                        "final_combined_score": result["content_similarity_score"],
                    }
                    for result in results
                ],
            }
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(encoded)))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(encoded)
        except (SimilarityDeadlineExceeded, TimeoutError):
            self.close_connection = True
            LAST_REQUEST_METRICS = {
                "status": "deadline_exceeded",
                "total_seconds": round(
                    time.perf_counter() - request_started, 6
                ),
            }
            self._respond(
                504,
                {"error": {"code": "DEADLINE_EXCEEDED"}},
            )
        except SimilarityCapacityExceeded:
            self._respond(503, {"error": {"code": "CAPACITY_EXCEEDED"}})
        except InvalidUploadedContentScope as exception:
            self._respond(422, {"error": {"code": exception.reason.upper()}})
        except (InvalidWorkerInput, UnicodeDecodeError, ValueError, json.JSONDecodeError):
            self._respond(422, {"error": {"code": "INVALID_INPUT"}})
        except (BrokenPipeError, ConnectionResetError):
            self.close_connection = True
        except Exception:
            self._respond(500, {"error": {"code": "PROCESSING_FAILED"}})
        finally:
            try:
                REPOSITORY_VECTOR_CACHE.flush()
            finally:
                COMPARISON_LOCK.release()


if __name__ == "__main__":
    host = os.environ.get("SIMILARITY_PERSISTENT_WORKER_HOST", "127.0.0.1")
    if host != "127.0.0.1":
        raise RuntimeError("The similarity worker must bind to loopback.")
    port = int(os.environ.get("SIMILARITY_PERSISTENT_WORKER_PORT", "18765"))
    server = ThreadingHTTPServer((host, port), Handler)
    if hasattr(signal, "SIGTERM"):
        signal.signal(
            signal.SIGTERM,
            lambda *_: threading.Thread(target=server.shutdown, daemon=True).start(),
        )
    try:
        server.serve_forever()
    finally:
        server.server_close()
