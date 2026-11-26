<?php

namespace App\Services;

use JsonException;
use Symfony\Component\Process\Process;

class ManuscriptTextExtractor
{
    public function extract(string $canonicalPath): string
    {
        return implode('', $this->extractParts($canonicalPath));
    }

    public function extractRaw(string $canonicalPath, ?float $timeoutSeconds = null): string
    {
        $maximumInputBytes = min(30 * 1024 * 1024, (int) config('researchnav.manuscript_search.maximum_input_bytes'));
        if (! is_file($canonicalPath) || is_link($canonicalPath) || filesize($canonicalPath) === false || filesize($canonicalPath) > $maximumInputBytes) {
            throw new ManuscriptTextExtractionException('Manuscript extraction failed.');
        }

        $configuredTimeout = (float) config('researchnav.manuscript_search.timeout_seconds');
        $timeout = $timeoutSeconds === null ? $configuredTimeout : min($configuredTimeout, max(0.001, $timeoutSeconds));
        $process = new Process([
            (string) config('researchnav.manuscript_search.python_binary'),
            '-c',
            'import sys; from similarity.document_reader import extract_text; sys.stdout.write(extract_text(sys.argv[1]))',
            $canonicalPath,
        ], app_path('Services'), $this->workerEnvironment(), null, $timeout);
        $maximumOutputBytes = (int) config('researchnav.manuscript_search.maximum_output_bytes');
        $outputBytes = 0;

        try {
            $process->run(function (string $type, string $buffer) use (&$outputBytes, $maximumOutputBytes): void {
                $outputBytes += strlen($buffer);
                if ($outputBytes > $maximumOutputBytes) {
                    throw new ManuscriptTextExtractionException('Manuscript extraction failed.');
                }
            });
        } catch (ManuscriptTextExtractionException $exception) {
            $process->stop();
            throw $exception;
        } catch (\Throwable) {
            $process->stop();
            throw new ManuscriptTextExtractionException('Manuscript extraction failed.');
        }

        $text = $process->getOutput();
        if (! $process->isSuccessful() || $process->getErrorOutput() !== '' || trim($text) === ''
            || str_contains($text, "\0") || strlen($text) > $maximumOutputBytes
            || mb_strlen($text) > (int) config('researchnav.manuscript_search.maximum_text_characters')) {
            throw new ManuscriptTextExtractionException('Manuscript extraction failed.');
        }

        return str_replace(["\r\n", "\r"], "\n", $text);
    }

    /** @return list<string> */
    public function extractParts(string $canonicalPath): array
    {
        $maximumInputBytes = min(30 * 1024 * 1024, (int) config('researchnav.manuscript_search.maximum_input_bytes'));
        if (! is_file($canonicalPath) || is_link($canonicalPath) || filesize($canonicalPath) === false || filesize($canonicalPath) > $maximumInputBytes) {
            throw new ManuscriptTextExtractionException('Manuscript extraction failed.');
        }

        $maximumOutputBytes = (int) config('researchnav.manuscript_search.maximum_output_bytes');
        $outputBytes = 0;
        $process = new Process([
            (string) config('researchnav.manuscript_search.python_binary'),
            (string) config('researchnav.manuscript_search.cli_path'),
            $canonicalPath,
        ], null, $this->workerEnvironment(), null, (float) config('researchnav.manuscript_search.timeout_seconds'));

        try {
            $process->run(function (string $type, string $buffer) use (&$outputBytes, $maximumOutputBytes): void {
                $outputBytes += strlen($buffer);
                if ($outputBytes > $maximumOutputBytes) {
                    throw new ManuscriptTextExtractionException('Manuscript extraction failed.');
                }
            });
        } catch (ManuscriptTextExtractionException $exception) {
            $process->stop();

            throw $exception;
        } catch (\Throwable) {
            $process->stop();

            throw new ManuscriptTextExtractionException('Manuscript extraction failed.');
        }

        if (! $process->isSuccessful() || $process->getErrorOutput() !== '') {
            throw new ManuscriptTextExtractionException('Manuscript extraction failed.');
        }

        return $this->validateOutput($process->getOutput(), $maximumOutputBytes);
    }

    /** @return list<string> */
    private function validateOutput(string $output, int $maximumOutputBytes): array
    {
        if ($output === '' || strlen($output) > $maximumOutputBytes) {
            throw new ManuscriptTextExtractionException('Manuscript extraction failed.');
        }

        try {
            $decoded = json_decode($output, true, 512, JSON_THROW_ON_ERROR);
        } catch (JsonException) {
            throw new ManuscriptTextExtractionException('Manuscript extraction failed.');
        }

        if (! is_array($decoded) || array_keys($decoded) !== ['status', 'parts'] || $decoded['status'] !== 'ready'
            || ! is_array($decoded['parts']) || $decoded['parts'] === []
            || array_filter($decoded['parts'], fn ($part): bool => ! is_string($part) || $part === '') !== []) {
            throw new ManuscriptTextExtractionException('Manuscript extraction failed.');
        }

        $text = implode('', $decoded['parts']);
        if (str_contains($text, "\0") || mb_strlen($text) > (int) config('researchnav.manuscript_search.maximum_text_characters')
            || preg_replace('/\s+/u', ' ', trim($text)) !== $text) {
            throw new ManuscriptTextExtractionException('Manuscript extraction failed.');
        }

        return array_values($decoded['parts']);
    }

    /** @return array<string, string|false> */
    private function workerEnvironment(): array
    {
        $inherited = array_merge(is_array(getenv()) ? getenv() : [], $_ENV, $_SERVER);
        $environment = array_fill_keys(array_keys($inherited), false);
        foreach (['PATH', 'PATHEXT', 'SystemRoot', 'ComSpec'] as $name) {
            foreach ($inherited as $key => $value) {
                if (strcasecmp((string) $key, $name) === 0 && is_scalar($value)) {
                    $environment[$name] = (string) $value;
                    break;
                }
            }
        }
        $environment['PYTHONIOENCODING'] = 'utf-8';
        $environment['PYTHONUTF8'] = '1';
        $environment['PYTHONDONTWRITEBYTECODE'] = '1';
        $environment['MANUSCRIPT_PART_CHARACTERS'] = (string) config('researchnav.manuscript_search.part_characters');

        return $environment;
    }
}
