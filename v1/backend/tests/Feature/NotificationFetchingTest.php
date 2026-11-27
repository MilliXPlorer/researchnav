<?php

namespace Tests\Feature;

use App\Models\User;
use App\Notifications\AccessRequestNotification;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class NotificationFetchingTest extends TestCase
{
    use RefreshDatabase;

    protected $seed = true;

    public function test_unread_count_requires_an_authenticated_active_account(): void
    {
        $this->getJson('/api/notifications/unread-count')->assertUnauthorized();

        $blocked = User::factory()->create(['role' => 'researcher', 'access_status' => 'blocked']);
        $this->withSession(['user_id' => $blocked->id])
            ->getJson('/api/notifications/unread-count')->assertForbidden();
    }

    public function test_count_is_scoped_to_the_actor_and_returns_no_notification_records(): void
    {
        $actor = $this->user();
        $other = $this->user();
        $this->notify($actor);
        $this->notify($actor);
        $this->notify($actor);
        $actor->notifications()->firstOrFail()->markAsRead();
        $this->notify($other);

        DB::enableQueryLog();
        $this->withSession(['user_id' => $actor->id])
            ->getJson('/api/notifications/unread-count')
            ->assertOk()->assertExactJson(['unread_count' => 2]);
        $queries = collect(DB::getQueryLog())
            ->pluck('query')->filter(fn (string $sql) => str_contains($sql, '"notifications"'));
        DB::disableQueryLog();

        $this->assertCount(1, $queries);
        $this->assertStringContainsString('count(*)', strtolower($queries->first()));
        $this->assertDatabaseCount('notifications', 4);
    }

    public function test_empty_count_is_zero_and_read_actions_are_reflected_immediately(): void
    {
        $actor = $this->user();
        $this->withSession(['user_id' => $actor->id])
            ->getJson('/api/notifications/unread-count')->assertExactJson(['unread_count' => 0]);
        $this->notify($actor);
        $id = $actor->notifications()->firstOrFail()->id;

        $this->getJson('/api/notifications/unread-count')->assertExactJson(['unread_count' => 1]);
        $this->patchJson("/api/notifications/{$id}/read", [], ['Origin' => 'http://localhost:5173'])
            ->assertOk()->assertJsonPath('data.id', $id);
        $this->getJson('/api/notifications/unread-count')->assertExactJson(['unread_count' => 0]);
    }

    public function test_full_list_keeps_pagination_and_cannot_mark_another_users_notification_read(): void
    {
        $actor = $this->user();
        for ($i = 0; $i < 20; $i++) {
            $this->notify($actor);
        }
        $other = $this->user();
        $this->notify($other);
        $id = $other->notifications()->firstOrFail()->id;

        $this->withSession(['user_id' => $actor->id])->getJson('/api/notifications')
            ->assertOk()->assertJsonPath('meta.total', 20)->assertJsonCount(15, 'data');
        $this->getJson('/api/notifications?page=2')->assertOk()->assertJsonCount(5, 'data');
        $this->patchJson("/api/notifications/{$id}/read", [], ['Origin' => 'http://localhost:5173'])
            ->assertNotFound();
        $this->getJson('/api/notifications/unread-count')->assertExactJson(['unread_count' => 20]);
    }

    public function test_user_can_delete_only_their_own_notification(): void
    {
        $actor = $this->user();
        $this->notify($actor);
        $actorNotification = $actor->notifications()->firstOrFail();
        $other = $this->user();
        $this->notify($other);
        $otherNotification = $other->notifications()->firstOrFail();

        $this->withSession(['user_id' => $actor->id])
            ->deleteJson("/api/notifications/{$otherNotification->id}", [], ['Origin' => 'http://localhost:5173'])
            ->assertNotFound();
        $this->assertDatabaseHas('notifications', ['id' => $otherNotification->id]);

        $this->deleteJson("/api/notifications/{$actorNotification->id}", [], ['Origin' => 'http://localhost:5173'])
            ->assertNoContent();
        $this->assertDatabaseMissing('notifications', ['id' => $actorNotification->id]);
        $this->getJson('/api/notifications/unread-count')->assertExactJson(['unread_count' => 0]);
    }
    public function test_user_can_clear_all_their_own_notifications(): void
    {
        $actor = $this->user();
        $other = $this->user();

        for ($i = 0; $i < 20; $i++) {
            $this->notify($actor);
        }

        $actor->notifications()->firstOrFail()->markAsRead();

        $this->notify($other);

        $this->withSession(['user_id' => $actor->id])
            ->deleteJson('/api/notifications', [], [
                'Origin' => 'http://localhost:5173',
            ])
            ->assertNoContent();

        $this->assertSame(0, $actor->notifications()->count());
        $this->assertSame(1, $other->notifications()->count());

        $this->getJson('/api/notifications/unread-count')
            ->assertExactJson(['unread_count' => 0]);
    }
    public function test_clear_all_handles_multiple_batches_with_mixed_dates(): void
    {
        $actor = $this->user();
        $other = $this->user();

        for ($i = 0; $i < 250; $i++) {
            $this->notify($actor);
        }

        foreach ($actor->notifications()->get() as $index => $notification) {
            $notification->forceFill([
                'created_at' => now()->subDays(($index * 17) % 31),
                'read_at' => $index % 2 === 0 ? now() : null,
            ])->save();
        }

        $this->notify($other);

        $this->assertSame(250, $actor->notifications()->count());

        $this->withSession(['user_id' => $actor->id])
            ->deleteJson('/api/notifications', [], [
                'Origin' => 'http://localhost:5173',
            ])->assertNoContent();

        $this->assertSame(0, $actor->notifications()->count());
        $this->assertSame(1, $other->notifications()->count());

        $this->getJson('/api/notifications/unread-count')
            ->assertExactJson(['unread_count' => 0]);

        $this->getJson('/api/notifications')
            ->assertOk()
            ->assertJsonCount(0, 'data');
    }

    public function test_admin_cleared_notifications_do_not_reappear(): void
    {
        $admin = User::factory()->create([
            'role' => 'admin',
            'is_admin' => true,
            'access_status' => 'active',
        ]);

        $applicant = User::factory()->create([
            'role' => 'researcher',
            'access_status' => 'blocked',
        ]);

        $accessRequest = \App\Models\AccessRequest::create([
            'user_id' => $applicant->id,
            'requested_role' => 'researcher',
            'status' => 'pending',
            'requested_at' => now(),
        ]);

        $this->withSession(['user_id' => $admin->id])
            ->getJson('/api/notifications/unread-count')
            ->assertOk()
            ->assertExactJson(['unread_count' => 1]);

        $this->deleteJson('/api/notifications', [], [
            'Origin' => 'http://localhost:5173',
        ])->assertNoContent();

        $this->getJson('/api/notifications/unread-count')
            ->assertExactJson(['unread_count' => 0]);

        $this->getJson('/api/notifications')
            ->assertOk()
            ->assertJsonCount(0, 'data');

        $this->assertDatabaseHas('access_requests', [
            'id' => $accessRequest->id,
            'status' => 'pending',
        ]);

        $newApplicant = User::factory()->create([
            'role' => 'researcher',
            'access_status' => 'blocked',
        ]);

        \App\Models\AccessRequest::create([
            'user_id' => $newApplicant->id,
            'requested_role' => 'researcher',
            'status' => 'pending',
            'requested_at' => now(),
        ]);

        $this->getJson('/api/notifications/unread-count')
            ->assertExactJson(['unread_count' => 1]);

        $this->getJson('/api/notifications')
            ->assertOk()
            ->assertJsonCount(1, 'data');
    }
    private function user(): User
    {
        return User::factory()->create(['role' => 'researcher', 'access_status' => 'active']);
    }

    private function notify(User $user): void
    {
        $user->notify(new AccessRequestNotification('ACCESS_REQUEST_APPROVED', 'Access approved', 'Your access was approved.'));
    }
}
