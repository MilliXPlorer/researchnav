param(
    [string]$PythonBinary = $env:SIMILARITY_PYTHON_BINARY,
    [string]$ModelPath = $env:SIMILARITY_FASTTEXT_MODEL_PATH,
    [string]$ModelSha256 = $env:SIMILARITY_FASTTEXT_MODEL_SHA256,
    [string]$Token = $env:SIMILARITY_PERSISTENT_WORKER_TOKEN,
    [int]$Port = 18765
)

$ErrorActionPreference = 'Stop'
if (-not $PythonBinary -or -not $ModelPath -or -not $Token) {
    throw 'Python binary, model path, and worker token are required.'
}
if (Get-NetTCPConnection -LocalAddress 127.0.0.1 -LocalPort $Port -State Listen -ErrorAction SilentlyContinue) {
    throw "Port $Port already has a loopback listener."
}
$env:SIMILARITY_FASTTEXT_MODEL_PATH = $ModelPath
$env:SIMILARITY_FASTTEXT_MODEL_SHA256 = $ModelSha256
$env:SIMILARITY_PERSISTENT_WORKER_TOKEN = $Token
$env:SIMILARITY_PERSISTENT_WORKER_HOST = '127.0.0.1'
$env:SIMILARITY_PERSISTENT_WORKER_PORT = [string]$Port
$env:OMP_NUM_THREADS = '2'
$env:OPENBLAS_NUM_THREADS = '2'
$env:MKL_NUM_THREADS = '2'
$env:NUMEXPR_NUM_THREADS = '2'
& $PythonBinary "$PSScriptRoot\..\app\Services\similarity\persistent_worker.py"
