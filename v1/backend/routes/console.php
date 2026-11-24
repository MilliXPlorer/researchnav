<?php

use App\Services\UploadedContentComparisonContext;
use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

Schedule::command('repository:reindex-manuscripts --retry-failed')
    ->everyTenMinutes()
    ->withoutOverlapping();

Schedule::command('repository:retry-private-file-deletions --limit=100')
    ->everyTenMinutes()
    ->withoutOverlapping();

Schedule::call(fn () => app(UploadedContentComparisonContext::class)->pruneExpired())
    ->name('prune-uploaded-content-comparison-contexts')
    ->everyMinute()
    ->withoutOverlapping();
