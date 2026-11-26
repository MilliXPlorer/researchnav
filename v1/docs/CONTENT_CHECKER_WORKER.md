# Content Checker Worker

The existing `researchnav-content-checker` service runs one Python 3.12 worker
on loopback. It loads the custom model once and serves only authenticated local
Laravel requests. Do not create one worker per CPU core.

## Runtime

Create an isolated environment outside release directories and install the
declared dependencies:

```bash
python3.12 -m venv /srv/researchnav/shared/venvs/content-checker
/srv/researchnav/shared/venvs/content-checker/bin/pip install -r /srv/researchnav/current/backend/requirements.txt
```

Windows CPython 3.12 x64 uses `fasttext_wheel-0.9.2-cp312-cp312-win_amd64.whl`.
Its expected SHA-256 is recorded in `fasttext-model-manifest.v1.json`; the wheel
itself is a generated runtime artifact and must not be committed. Ubuntu builds
the declared upstream `fasttext==0.9.2` package and therefore needs standard C++
build tooling during environment provisioning.

## Configuration

Store production worker secrets in `/etc/researchnav/content-checker.env` with
permissions restricted to the service account:

```dotenv
SIMILARITY_FASTTEXT_MODEL_PATH=/srv/researchnav/shared/models/fasttext/researchnav_fasttext.bin
SIMILARITY_FASTTEXT_MODEL_SHA256=f287319b1894a2a4921c300a138f23ccb878cbf9dcd9ad6d31fb85e2116aadea
SIMILARITY_PERSISTENT_WORKER_TOKEN=<random-secret>
```

Laravel uses the same token and:

```dotenv
SIMILARITY_PERSISTENT_WORKER_URL=http://127.0.0.1:18765
```

Install or update `backend/deploy/researchnav-content-checker.service` under the
existing service name, then verify readiness locally without printing the token:

```bash
curl --fail --silent --show-error \
  -H "Authorization: Bearer ${SIMILARITY_PERSISTENT_WORKER_TOKEN}" \
  http://127.0.0.1:18765/ready
```

The service binds only to `127.0.0.1`, requires the token for readiness,
metrics, and scoring, and suppresses HTTP request logging. Diagnostics contain
aggregate durations and counts only, never manuscript bodies or vectors. The
1.6 GB systemd limit leaves headroom above the measured approximately 1.2 GB
private worker memory. Laravel falls back to explicit lexical-only scoring when
the persistent worker is unavailable.
