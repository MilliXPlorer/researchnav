import numpy as np

from similarity.repository_vector_cache import RepositoryVectorCache


def make_cache(path=None, maximum=2, disk_maximum=10, model="model-a"):
    return RepositoryVectorCache(
        maximum=maximum,
        model_sha256=model,
        dimension=3,
        disk_path=str(path) if path else None,
        disk_maximum=disk_maximum,
    )


def test_memory_cache_reuses_vectors():
    cache = make_cache()
    vector = np.array([1, 2, 3], dtype=np.float32)

    cache.put("paragraph", vector)

    np.testing.assert_array_equal(
        cache.get("paragraph"), vector
    )

    assert cache.hits == 1
    assert cache.memory_hits == 1


def test_disk_cache_survives_restart(tmp_path):
    path = tmp_path / "vectors.sqlite3"
    vector = np.array([1, 2, 3], dtype=np.float32)

    first = make_cache(path)
    first.put("paragraph", vector)
    first.close()

    second = make_cache(path)

    try:
        np.testing.assert_array_equal(
            second.get("paragraph"), vector
        )
        assert second.disk_hits == 1
        assert second.misses == 0
    finally:
        second.close()


def test_memory_eviction_preserves_disk_vectors(tmp_path):
    cache = make_cache(tmp_path / "vectors.sqlite3", maximum=1)
    vector = np.array([1, 2, 3], dtype=np.float32)

    try:
        cache.put("first", vector)
        cache.put("second", vector)

        assert len(cache.values) == 1

        np.testing.assert_array_equal(
            cache.get("first"), vector
        )

        assert cache.disk_hits == 1
    finally:
        cache.close()


def test_disk_capacity_is_bounded_after_flush(tmp_path):
    cache = make_cache(
        tmp_path / "vectors.sqlite3",
        maximum=0,
        disk_maximum=2,
    )

    vector = np.array([1, 2, 3], dtype=np.float32)

    try:
        for index in range(5):
            cache.put(str(index), vector)

        cache.flush()

        count = cache.connection.execute(
            "SELECT COUNT(*) FROM repository_vectors"
        ).fetchone()[0]

        assert count == 2
        assert cache.get("0") is None
        assert cache.get("4") is not None
    finally:
        cache.close()


def test_model_change_invalidates_cached_vectors(tmp_path):
    path = tmp_path / "vectors.sqlite3"

    first = make_cache(path, model="model-a")
    first.put(
        "paragraph",
        np.array([1, 2, 3], dtype=np.float32),
    )
    first.close()

    second = make_cache(path, model="model-b")

    try:
        assert second.get("paragraph") is None
    finally:
        second.close()


def test_invalid_vectors_are_not_cached():
    cache = make_cache()

    invalid = [
        np.array([0, 0, 0], dtype=np.float32),
        np.array([1, 2], dtype=np.float32),
        np.array([1, np.nan, 3], dtype=np.float32),
        np.array([1, np.inf, 3], dtype=np.float32),
    ]

    for index, vector in enumerate(invalid):
        cache.put(str(index), vector)
        assert cache.get(str(index)) is None

    assert len(cache.values) == 0


def test_disk_failure_retains_memory_cache(tmp_path):
    blocked = tmp_path / "blocked"
    blocked.write_text("not a directory")

    cache = make_cache(blocked / "vectors.sqlite3")

    assert cache.connection is None
    assert cache.disk_errors == 1

    vector = np.array([1, 2, 3], dtype=np.float32)

    cache.put("paragraph", vector)

    np.testing.assert_array_equal(
        cache.get("paragraph"), vector
    )


def test_corrupted_disk_vector_is_treated_as_miss(tmp_path):
    cache = make_cache(
        tmp_path / "vectors.sqlite3",
        maximum=0,
    )

    try:
        cache.connection.execute(
            "INSERT INTO repository_vectors VALUES (?, ?)",
            (cache._key("paragraph"), b"invalid"),
        )
        cache.connection.commit()

        assert cache.get("paragraph") is None
    finally:
        cache.close()


def test_semantic_matrix_cold_and_warm_cache_are_identical(tmp_path):
    from similarity.engine import _content_semantic_matrix

    class FakeModel:
        def get_dimension(self):
            return 3

        def get_sentence_vector(self, text):
            vectors = {
                "first paragraph": [0.123456, 0.789123, 0.456789],
                "second paragraph": [0.987654, 0.321987, 0.654321],
                "invalid paragraph": [0, 0, 0],
            }
            return np.array(vectors[text], dtype=np.float32)

    paragraphs = [
        {"scoring_text": "first paragraph"},
        {"scoring_text": "second paragraph"},
        {"scoring_text": "invalid paragraph"},
    ]

    model = FakeModel()
    disk = tmp_path / "vectors.sqlite3"

    first = make_cache(disk)

    try:
        cold, cold_available, cold_generated = (
            _content_semantic_matrix(paragraphs, model, first)
        )

        warm, warm_available, warm_generated = (
            _content_semantic_matrix(paragraphs, model, first)
        )

        np.testing.assert_array_equal(cold, warm)
        np.testing.assert_array_equal(cold_available, warm_available)

        assert cold_generated == 3
        assert warm_generated == 1
        assert cold_available.tolist() == [True, True, False]
    finally:
        first.close()

    second = make_cache(disk)

    try:
        restored, restored_available, restored_generated = (
            _content_semantic_matrix(paragraphs, model, second)
        )

        np.testing.assert_array_equal(cold, restored)
        np.testing.assert_array_equal(
            cold_available, restored_available
        )

        assert restored_generated == 1
        assert second.disk_hits == 2
    finally:
        second.close()
