"""Bounded localhost similarity worker that reuses one loaded FastText model."""

from __future__ import annotations

import hashlib
import json
import os
import secrets
import signal
import threading
import time
from collections import OrderedDict
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any

import fasttext

from cli import MAX_INPUT_BYTES, _uploaded_content_payload
from engine import InvalidUploadedContentScope, InvalidWorkerInput, SimilarityCapacityExceeded, compare_query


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


class RepositoryVectorCache:
    def __init__(self, maximum: int = 10_000) -> None:
        self.maximum = maximum
        self.values: OrderedDict[str, Any] = OrderedDict()
        self.hits = 0
        self.misses = 0

    def _key(self, text: str) -> str:
        content = f"{MODEL_SHA256}:content-paragraph.v1:{text}".encode("utf-8")
        return hashlib.sha256(content).hexdigest()

    def get(self, text: str) -> Any | None:
        key = self._key(text)
        vector = self.values.get(key)
        if vector is None:
            self.misses += 1
            return None
        self.hits += 1
        self.values.move_to_end(key)
        return vector

    def put(self, text: str, vector: Any) -> None:
        key = self._key(text)
        self.values[key] = vector.copy()
        self.values.move_to_end(key)
        while len(self.values) > self.maximum:
            self.values.popitem(last=False)


REPOSITORY_VECTOR_CACHE = RepositoryVectorCache(
    int(os.environ.get("SIMILARITY_REPOSITORY_VECTOR_CACHE_SIZE", "10000"))
)
SEMANTIC_CALIBRATION = json.loads(os.environ.get("SIMILARITY_CONTENT_SEMANTIC_CALIBRATION", "{}"))


class Handler(BaseHTTPRequestHandler):
    server_version = "ResearchNAVSimilarity/1"

    def log_message(self, format: str, *args: Any) -> None:
        return

    def _respond(self, status: int, payload: dict[str, Any]) -> None:
        encoded = json.dumps(payload, ensure_ascii=False, separators=(",", ":")).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(encoded)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(encoded)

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
        try:
            request_started = time.perf_counter()
            length = int(self.headers.get("Content-Length", "0"))
            if length < 1 or length > MAX_INPUT_BYTES:
                raise InvalidWorkerInput("Invalid request size.")
            raw = self.rfile.read(length).decode("utf-8")
            parsing_finished = time.perf_counter()
            query, candidates = _uploaded_content_payload(raw)
            include_paragraph_matches = json.loads(raw).get("include_paragraph_matches", True)
            scoring_started = time.perf_counter()
            results = compare_query(
                query, candidates, MODEL, uploaded_content=True,
                repository_vector_cache=REPOSITORY_VECTOR_CACHE,
                semantic_calibration=SEMANTIC_CALIBRATION,
            )
            if not include_paragraph_matches:
                for result in results:
                    result["content_checker_metadata"]["paragraph_matches"] = []
            scoring_finished = time.perf_counter()
            payload = {
                "results": results, "worker_pid": os.getpid(), "model_sha256": MODEL_SHA256,
            }
            serialization_started = time.perf_counter()
            encoded = json.dumps(payload, ensure_ascii=False, separators=(",", ":")).encode()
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
        except SimilarityCapacityExceeded:
            self._respond(503, {"error": {"code": "CAPACITY_EXCEEDED"}})
        except InvalidUploadedContentScope as exception:
            self._respond(422, {"error": {"code": exception.reason.upper()}})
        except (InvalidWorkerInput, UnicodeDecodeError, ValueError, json.JSONDecodeError):
            self._respond(422, {"error": {"code": "INVALID_INPUT"}})
        except Exception:
            self._respond(500, {"error": {"code": "PROCESSING_FAILED"}})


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
