"""Bounded persistent storage for repository FastText vectors."""

from __future__ import annotations

import hashlib
import sqlite3
from collections import OrderedDict
from pathlib import Path

import numpy as np


class RepositoryVectorCache:
    def __init__(
        self,
        maximum: int = 10_000,
        *,
        model_sha256: str,
        dimension: int,
        disk_path: str | None = None,
        disk_maximum: int = 500_000,
    ) -> None:
        self.maximum = max(0, maximum)
        self.disk_maximum = max(0, disk_maximum)
        self.model_sha256 = model_sha256
        self.dimension = dimension

        self.values: OrderedDict[str, np.ndarray] = OrderedDict()

        self.hits = 0
        self.misses = 0
        self.memory_hits = 0
        self.disk_hits = 0
        self.disk_errors = 0

        self.connection: sqlite3.Connection | None = None
        self.pending_writes = 0

        if disk_path and self.disk_maximum:
            self._open_disk(disk_path)

    def _open_disk(self, disk_path: str) -> None:
        try:
            path = Path(disk_path)
            path.parent.mkdir(
                parents=True, exist_ok=True, mode=0o700
            )

            self.connection = sqlite3.connect(
                str(path),
                timeout=5,
                check_same_thread=False,
            )

            self.connection.execute("PRAGMA journal_mode=WAL")
            self.connection.execute("PRAGMA synchronous=NORMAL")
            self.connection.execute("PRAGMA cache_size=-8192")
            self.connection.execute(
                "PRAGMA journal_size_limit=16777216"
            )

            self.connection.execute(
                """
                CREATE TABLE IF NOT EXISTS repository_vectors (
                    cache_key TEXT PRIMARY KEY,
                    vector BLOB NOT NULL
                )
                """
            )

            self.connection.commit()

        except (sqlite3.Error, OSError):
            self._disable_disk()

    def _disable_disk(self) -> None:
        self.disk_errors += 1

        if self.connection is not None:
            try:
                self.connection.close()
            except sqlite3.Error:
                pass

        self.connection = None
        self.pending_writes = 0

    def _key(self, text: str) -> str:
        content = (
            f"{self.model_sha256}:"
            f"content-paragraph.v2-raw:"
            f"{self.dimension}:{text}"
        ).encode("utf-8")

        return hashlib.sha256(content).hexdigest()

    def _remember(
        self, key: str, vector: np.ndarray
    ) -> None:
        if not self.maximum:
            return

        self.values[key] = vector.copy()
        self.values.move_to_end(key)

        while len(self.values) > self.maximum:
            self.values.popitem(last=False)

    def _valid(self, vector: np.ndarray) -> bool:
        if (
            vector.ndim != 1
            or vector.size != self.dimension
            or not bool(np.isfinite(vector).all())
        ):
            return False

        norm = float(np.linalg.norm(vector))
        return bool(np.isfinite(norm) and norm > 0)

    def get(self, text: str) -> np.ndarray | None:
        key = self._key(text)
        vector = self.values.get(key)

        if vector is not None:
            self.hits += 1
            self.memory_hits += 1
            self.values.move_to_end(key)
            return vector

        if self.connection is not None:
            try:
                row = self.connection.execute(
                    """
                    SELECT vector
                    FROM repository_vectors
                    WHERE cache_key = ?
                    """,
                    (key,),
                ).fetchone()

                if row is not None:
                    raw = row[0]

                    if (
                        isinstance(raw, bytes)
                        and len(raw) == self.dimension * 4
                    ):
                        vector = np.frombuffer(
                            raw, dtype="<f4"
                        ).copy()

                        if self._valid(vector):
                            self.hits += 1
                            self.disk_hits += 1
                            self._remember(key, vector)
                            return vector

                    self.connection.execute(
                        """
                        DELETE FROM repository_vectors
                        WHERE cache_key = ?
                        """,
                        (key,),
                    )

            except (sqlite3.Error, ValueError):
                self._disable_disk()

        self.misses += 1
        return None

    def put(
        self, text: str, vector: np.ndarray
    ) -> None:
        vector = np.asarray(vector, dtype=np.float32)

        if not self._valid(vector):
            return

        key = self._key(text)

        self._remember(key, vector)

        if self.connection is None:
            return

        try:
            self.connection.execute(
                """
                INSERT OR IGNORE INTO repository_vectors
                    (cache_key, vector)
                VALUES (?, ?)
                """,
                (
                    key,
                    vector.astype("<f4").tobytes(),
                ),
            )

            self.pending_writes += 1

            if self.pending_writes >= 1024:
                self.flush()

        except sqlite3.Error:
            self._disable_disk()

    def flush(self) -> None:
        if self.connection is None:
            return

        try:
            count = self.connection.execute(
                "SELECT COUNT(*) FROM repository_vectors"
            ).fetchone()[0]

            excess = count - self.disk_maximum

            if excess > 0:
                self.connection.execute(
                    """
                    DELETE FROM repository_vectors
                    WHERE rowid IN (
                        SELECT rowid
                        FROM repository_vectors
                        ORDER BY rowid
                        LIMIT ?
                    )
                    """,
                    (excess,),
                )

            self.connection.commit()
            self.pending_writes = 0

        except sqlite3.Error:
            self._disable_disk()

    def close(self) -> None:
        self.flush()

        if self.connection is not None:
            self.connection.close()
            self.connection = None