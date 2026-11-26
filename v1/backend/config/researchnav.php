<?php

/** @return string */
$canonicalOrigin = static function (string $url): string {
    $url = trim($url);
    $parts = parse_url($url);

    if ($url === '' || $parts === false || ! isset($parts['scheme'], $parts['host'])
        || isset($parts['user'], $parts['pass'])
        || ! in_array(strtolower($parts['scheme']), ['http', 'https'], true)
        || (isset($parts['port']) && ($parts['port'] < 1 || $parts['port'] > 65535))) {
        throw new InvalidArgumentException('APP_URL and APP_ORIGINS must contain valid HTTP(S) origins.');
    }

    $scheme = strtolower($parts['scheme']);
    $host = strtolower($parts['host']);
    $port = $parts['port'] ?? null;
    $defaultPort = ($scheme === 'http' && $port === 80) || ($scheme === 'https' && $port === 443);

    return $scheme.'://'.$host.($port !== null && ! $defaultPort ? ':'.$port : '');
};

$configuredOrigins = array_filter(array_map('trim', explode(',', (string) env('APP_ORIGINS', ''))));
$origins = [$canonicalOrigin((string) env('APP_URL', 'http://localhost'))];
$weightedSimilarityPolicy = [
    'title_weight' => '0.30',
    'content_weight' => '0.70',
    'moderate_threshold' => '0.40',
    'high_threshold' => '0.70',
    'title_alert_threshold' => '0.90',
];
foreach ($configuredOrigins as $origin) {
    $origins[] = $canonicalOrigin($origin);
}

return [
    'consolidation' => [
        // Disabled until every source relationship has a parity-tested adapter.
        'read_shadow' => (bool) env('RESEARCHNAV_CONSOLIDATION_READ_SHADOW', false),
    ],
    'allowed_origins' => array_values(array_unique($origins)),
    'trusted_proxies' => array_values(array_filter(array_map('trim', explode(',', (string) env('TRUSTED_PROXIES', '127.0.0.1'))))),
    'bootstrap_admin_email' => env('BOOTSTRAP_ADMIN_EMAIL'),
    'frontend_url' => $canonicalOrigin((string) env('FRONTEND_URL', env('APP_URL', 'http://localhost'))),
    'research_study_import_source' => storage_path('app/private/research_studies/ics'),
    'grouped_downloads' => [
        // Source files are individually constrained by PrivateDocumentFileResolver.
        // These caps also bound the aggregate work requested by a ZIP download.
        'maximum_files' => (int) env('GROUPED_DOWNLOAD_MAXIMUM_FILES', 100),
        'maximum_source_bytes' => (int) env('GROUPED_DOWNLOAD_MAXIMUM_SOURCE_BYTES', 104_857_600),
    ],
    'similarity' => [
        // Policy names and values are versioned application configuration, not
        // deploy-time environment tuning. A version therefore always names its
        // exact decision contract.
        'algorithm_version' => 'title-content-weighted-v1',
        'policies' => ['title-content-weighted-v1' => $weightedSimilarityPolicy],
        ...$weightedSimilarityPolicy,
        // This child receives verified text and IDs only; no database credentials or private-document path is provided.
        'python_binary' => env('SIMILARITY_PYTHON_BINARY', 'python'),
        'cli_path' => app_path('Services/similarity/cli.py'),
        'fasttext_model_path' => env('SIMILARITY_FASTTEXT_MODEL_PATH', ''),
        'persistent_worker_url' => env('SIMILARITY_PERSISTENT_WORKER_URL', ''),
        'persistent_worker_token' => env('SIMILARITY_PERSISTENT_WORKER_TOKEN', ''),
        'persistent_worker_model_sha256' => env('SIMILARITY_FASTTEXT_MODEL_SHA256', ''),
        'persistent_worker_startup_timeout_seconds' => (int) env('SIMILARITY_PERSISTENT_WORKER_STARTUP_TIMEOUT_SECONDS', 10),
        'persistent_worker_request_timeout_seconds' => (int) env('SIMILARITY_PERSISTENT_WORKER_REQUEST_TIMEOUT_SECONDS', 180),
        'timeout_seconds' => (int) env('SIMILARITY_TIMEOUT_SECONDS', 20),
        'maximum_candidates' => (int) env('SIMILARITY_MAXIMUM_CANDIDATES', 1000),
        'content_shortlist_size' => (int) env('SIMILARITY_CONTENT_SHORTLIST_SIZE', 20),
        'content_semantic_calibration' => [
            'version' => 'researchnav-fasttext-100d-v1',
            'model_sha256' => 'f287319b1894a2a4921c300a138f23ccb878cbf9dcd9ad6d31fb85e2116aadea',
            // P95 across the versioned synthetic unrelated and boilerplate pairs.
            'negative_baseline' => 0.810757,
            'semantic_evidence_threshold' => 0.42,
            'semantic_rescue_threshold' => 0.55,
            'minimum_lexical_support' => 0.04,
            'minimum_distinctive_terms' => 2,
            'minimum_meaningful_tokens' => 6,
        ],
        'content_request_budget_seconds' => (int) env('SIMILARITY_CONTENT_REQUEST_BUDGET_SECONDS', 210),
        'canonical_extraction_budget_seconds' => (int) env('SIMILARITY_CANONICAL_EXTRACTION_BUDGET_SECONDS', 120),
        'php_memory_limit' => env('SIMILARITY_PHP_MEMORY_LIMIT', '512M'),
        'maximum_input_bytes' => (int) env('SIMILARITY_MAXIMUM_INPUT_BYTES', 268435456),
        'maximum_output_bytes' => (int) env('SIMILARITY_MAXIMUM_OUTPUT_BYTES', 2097152),
        'content_stage_b_maximum_output_bytes' => (int) env('SIMILARITY_CONTENT_STAGE_B_MAXIMUM_OUTPUT_BYTES', 4194304),
        'upload_text_cache_ttl_seconds' => (int) env('SIMILARITY_UPLOAD_TEXT_CACHE_TTL_SECONDS', 900),
        'comparison_context_maximum_per_user' => (int) env('SIMILARITY_COMPARISON_CONTEXT_MAXIMUM_PER_USER', 5),
        'comparison_context_maximum_global' => (int) env('SIMILARITY_COMPARISON_CONTEXT_MAXIMUM_GLOBAL', 500),
        'comparison_context_maximum_user_bytes' => (int) env('SIMILARITY_COMPARISON_CONTEXT_MAXIMUM_USER_BYTES', 20971520),
        'comparison_context_maximum_global_bytes' => (int) env('SIMILARITY_COMPARISON_CONTEXT_MAXIMUM_GLOBAL_BYTES', 268435456),
        // Evidence is calculated over the complete chapter scope used by the
        // upload scorer.  Do not truncate it: reject work that exceeds these
        // bounded limits instead.
        'comparison_maximum_characters' => (int) env('SIMILARITY_COMPARISON_MAXIMUM_CHARACTERS', 2000000),
        'comparison_maximum_tokens' => (int) env('SIMILARITY_COMPARISON_MAXIMUM_TOKENS', 100000),
        'comparison_timeout_seconds' => (int) env('SIMILARITY_COMPARISON_TIMEOUT_SECONDS', 10),
    ],
    'manuscript_search' => [
        // The worker receives one verified canonical private-disk path by argv.
        'python_binary' => env('MANUSCRIPT_SEARCH_PYTHON_BINARY', 'python'),
        'cli_path' => env('MANUSCRIPT_SEARCH_CLI_PATH', app_path('Services/manuscript_text_cli.py')),
        'timeout_seconds' => (int) env('MANUSCRIPT_SEARCH_TIMEOUT_SECONDS', 30),
        'maximum_input_bytes' => (int) env('MANUSCRIPT_SEARCH_MAXIMUM_INPUT_BYTES', 31457280),
        'maximum_output_bytes' => (int) env('MANUSCRIPT_SEARCH_MAXIMUM_OUTPUT_BYTES', 8388608),
        'maximum_text_characters' => (int) env('MANUSCRIPT_SEARCH_MAXIMUM_TEXT_CHARACTERS', 1000000),
        'part_characters' => (int) env('MANUSCRIPT_SEARCH_PART_CHARACTERS', 100000),
        'extractor_version' => env('MANUSCRIPT_SEARCH_EXTRACTOR_VERSION', 'manuscript-text/1'),
    ],
];
