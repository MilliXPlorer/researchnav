<?php

namespace Tests;

use App\Models\ClassSection;
use App\Models\ResearchDocument;
use App\Models\User;
use Illuminate\Foundation\Testing\TestCase as BaseTestCase;
use Illuminate\Support\Facades\DB;
use LogicException;

abstract class TestCase extends BaseTestCase
{
    public function createApplication()
    {
        if (is_file(dirname(__DIR__).'/bootstrap/cache/config.php')) {
            throw new LogicException('Tests cannot run with cached application configuration.');
        }

        $app = parent::createApplication();
        $connection = $app['config']->get('database.default');
        $database = $app['config']->get("database.connections.{$connection}.database");
        $url = $app['config']->get("database.connections.{$connection}.url");

        if ($app->environment() !== 'testing' || $connection !== 'sqlite' || $database !== ':memory:' || filled($url)) {
            throw new LogicException('Tests require the isolated in-memory SQLite database.');
        }

        return $app;
    }

    protected function assignResearcherToDocument(User $researcher, ResearchDocument $research): void
    {
        if ($research->section_id === null) {
            $section = ClassSection::query()->create([
                'instructor_id' => User::factory()->create(['role' => 'instructor'])->id,
                'name' => 'Assigned section '.fake()->unique()->numberBetween(1, 999999),
            ]);
            $research->update(['section_id' => $section->id]);
        }

        DB::table('class_section_members')->insert([
            'class_section_id' => $research->section_id,
            'research_document_id' => $research->id,
            'user_id' => $researcher->id,
            'created_at' => now(),
            'updated_at' => now(),
        ]);
    }
}
