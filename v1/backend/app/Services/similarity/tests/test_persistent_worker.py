import importlib.util
import json
import threading
from concurrent.futures import ThreadPoolExecutor
from http.client import HTTPConnection
from pathlib import Path
from types import SimpleNamespace

import pytest
from http.server import ThreadingHTTPServer

from similarity import cli as cli_module
from similarity import engine as engine_module


@pytest.fixture
def worker(monkeypatch, tmp_path):
    model_path = tmp_path / "fake_model.bin"
    model_path.write_bytes(b"test-model")

    fake_model = SimpleNamespace(
        get_dimension=lambda: 100,
        get_words=lambda: ["research", "education"],
    )

    fake_fasttext = SimpleNamespace(
        load_model=lambda path: fake_model
    )

    monkeypatch.setitem(
        __import__("sys").modules, "fasttext", fake_fasttext
    )
    monkeypatch.setitem(
        __import__("sys").modules, "cli", cli_module
    )
    monkeypatch.setitem(
        __import__("sys").modules, "engine", engine_module
    )

    monkeypatch.setenv(
        "SIMILARITY_FASTTEXT_MODEL_PATH", str(model_path)
    )
    monkeypatch.setenv(
        "SIMILARITY_PERSISTENT_WORKER_TOKEN", "test-token"
    )
    monkeypatch.delenv(
        "SIMILARITY_FASTTEXT_MODEL_SHA256", raising=False
    )
    monkeypatch.setenv(
        "SIMILARITY_CONTENT_SEMANTIC_CALIBRATION", "{}"
    )

    worker_path = (
        Path(__file__).resolve().parents[1]
        / "persistent_worker.py"
    )

    spec = importlib.util.spec_from_file_location(
        "persistent_worker_test", worker_path
    )

    module = importlib.util.module_from_spec(spec)
    monkeypatch.syspath_prepend(str(worker_path.parent))
    monkeypatch.delenv(
        "SIMILARITY_REPOSITORY_VECTOR_CACHE_PATH",
        raising=False,
    )
    spec.loader.exec_module(module)

    monkeypatch.setattr(
        module,
        "_uploaded_content_payload",
        lambda raw: ("test content", []),
    )

    return module


@pytest.fixture
def server(worker):
    httpd = ThreadingHTTPServer(
        ("127.0.0.1", 0), worker.Handler
    )

    thread = threading.Thread(
        target=httpd.serve_forever,
        daemon=True,
    )
    thread.start()

    try:
        yield httpd.server_address[1]
    finally:
        httpd.shutdown()
        httpd.server_close()
        thread.join(timeout=5)


def request(port, method, path, body=None):
    connection = HTTPConnection(
        "127.0.0.1", port, timeout=5
    )

    headers = {
        "Authorization": "Bearer test-token",
        "Content-Type": "application/json",
    }

    try:
        connection.request(
            method,
            path,
            body=body,
            headers=headers,
        )

        response = connection.getresponse()

        return (
            response.status,
            json.loads(response.read()),
        )
    finally:
        connection.close()


def test_worker_rejects_concurrent_comparisons(
    worker, server, monkeypatch
):
    entered = threading.Event()
    release = threading.Event()
    calls = []

    def slow_compare(*args, **kwargs):
        calls.append(1)
        entered.set()

        if not release.wait(timeout=10):
            raise RuntimeError("Test comparison timed out")

        return []

    monkeypatch.setattr(
        worker, "compare_query", slow_compare
    )

    with ThreadPoolExecutor(max_workers=1) as executor:
        first = executor.submit(
            request,
            server,
            "POST",
            "/uploaded-content",
            "{}",
        )

        try:
            assert entered.wait(timeout=5)

            status, payload = request(
                server,
                "POST",
                "/uploaded-content",
                "{}",
            )

            assert status == 503
            assert payload == {
                "error": {"code": "WORKER_BUSY"}
            }

            assert len(calls) == 1

            status, payload = request(
                server, "GET", "/ready"
            )

            assert status == 200
            assert payload["status"] == "ready"

            status, payload = request(
                server, "GET", "/metrics"
            )

            assert status == 200
            assert "repository_vector_cache" in payload

        finally:
            release.set()

        status, payload = first.result(timeout=5)

        assert status == 200
        assert payload["results"] == []

    status, payload = request(
        server,
        "POST",
        "/uploaded-content",
        "{}",
    )

    assert status == 200
    assert len(calls) == 2


def test_worker_releases_lock_after_failure(
    worker, server, monkeypatch
):
    def failed_compare(*args, **kwargs):
        raise RuntimeError("Simulated scoring failure")

    monkeypatch.setattr(
        worker, "compare_query", failed_compare
    )

    status, payload = request(
        server,
        "POST",
        "/uploaded-content",
        "{}",
    )

    assert status == 500
    assert payload == {
        "error": {"code": "PROCESSING_FAILED"}
    }

    assert not worker.COMPARISON_LOCK.locked()

    monkeypatch.setattr(
        worker,
        "compare_query",
        lambda *args, **kwargs: [],
    )

    status, payload = request(
        server,
        "POST",
        "/uploaded-content",
        "{}",
    )

    assert status == 200
    assert payload["results"] == []


@pytest.mark.parametrize(
    "error_type",
    [BrokenPipeError, ConnectionResetError],
)
def test_response_handles_disconnected_client(
    worker, monkeypatch, error_type
):
    handler = object.__new__(worker.Handler)
    handler.close_connection = False

    def disconnected(*args, **kwargs):
        raise error_type("Simulated client disconnect")

    monkeypatch.setattr(
        handler, "send_response", disconnected
    )

    handler._respond(
        503, {"error": {"code": "WORKER_BUSY"}}
    )

    assert handler.close_connection is True

def test_worker_deadline_rejects_results_and_recovers(
    worker, server, monkeypatch
):
    import time

    monkeypatch.setattr(
        worker, "REQUEST_DEADLINE_SECONDS", 1
    )

    def expired_compare(*args, **kwargs):
        time.sleep(1.1)
        kwargs["deadline_check"]()
        pytest.fail("Expired comparison continued.")

    monkeypatch.setattr(
        worker, "compare_query", expired_compare
    )

    status, payload = request(
        server,
        "POST",
        "/uploaded-content",
        "{}",
    )

    assert status == 504
    assert payload == {
        "error": {"code": "DEADLINE_EXCEEDED"}
    }
    assert "results" not in payload

    assert worker.LAST_REQUEST_METRICS["status"] == (
        "deadline_exceeded"
    )

    assert worker.COMPARISON_LOCK.acquire(timeout=2)
    worker.COMPARISON_LOCK.release()

    monkeypatch.setattr(
        worker, "REQUEST_DEADLINE_SECONDS", 165
    )

    monkeypatch.setattr(
        worker,
        "compare_query",
        lambda *args, **kwargs: [],
    )

    status, payload = request(
        server,
        "POST",
        "/uploaded-content",
        "{}",
    )

    assert status == 200
    assert payload["results"] == []


def test_worker_rejects_late_success(
    worker, server, monkeypatch
):
    import time

    monkeypatch.setattr(
        worker, "REQUEST_DEADLINE_SECONDS", 1
    )

    def late_compare(*args, **kwargs):
        time.sleep(1.1)
        return []

    monkeypatch.setattr(
        worker, "compare_query", late_compare
    )

    status, payload = request(
        server,
        "POST",
        "/uploaded-content",
        "{}",
    )

    assert status == 504
    assert payload == {
        "error": {"code": "DEADLINE_EXCEEDED"}
    }


def test_semantic_matrix_stops_at_deadline_checkpoint():
    import numpy as np

    generated = []
    checkpoints = []

    class FakeModel:
        def get_dimension(self):
            return 3

        def get_sentence_vector(self, text):
            generated.append(text)
            return np.array(
                [0.2, 0.4, 0.6],
                dtype=np.float32,
            )

    paragraphs = [
        {"scoring_text": f"paragraph {index}"}
        for index in range(100)
    ]

    def check_deadline():
        checkpoints.append(1)

        if len(checkpoints) >= 4:
            raise engine_module.SimilarityDeadlineExceeded(
                "Simulated deadline."
            )

    with pytest.raises(
        engine_module.SimilarityDeadlineExceeded
    ):
        engine_module._content_semantic_matrix(
            paragraphs,
            FakeModel(),
            deadline_check=check_deadline,
        )

    assert len(generated) == 3
    assert len(checkpoints) == 4


def test_compare_query_propagates_deadline():
    def expired():
        raise engine_module.SimilarityDeadlineExceeded(
            "Simulated deadline."
        )

    with pytest.raises(
        engine_module.SimilarityDeadlineExceeded
    ):
        engine_module.compare_query(
            "CHAPTER 1\n\nResearch methodology.",
            [],
            None,
            uploaded_content=True,
            deadline_check=expired,
        )
