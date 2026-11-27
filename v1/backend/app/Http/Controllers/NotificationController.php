<?php

namespace App\Http\Controllers;

use App\Http\Resources\NotificationResource;
use App\Services\AccessRequestService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class NotificationController extends DomainController
{
    private function visibleNotifications($actor)
    {
        return $actor->notifications()
            ->whereNull('data->dismissed_at');
    }

    private function dismissNotification($item): void
    {
        $data = $item->data;

        if (
            ($data['access_request_id'] ?? null) !== null
        ) {
            $data['dismissed_at'] = now()->toISOString();

            $item->forceFill([
                'data' => $data,
                'read_at' => $item->read_at ?? now(),
            ])->save();

            return;
        }

        $item->delete();
    }

    public function unreadCount(
        Request $request,
        AccessRequestService $accessRequests
    ) {
        $actor = $this->actor($request);
        $accessRequests->syncPendingNotificationsFor($actor);

        return response()->json([
            'unread_count' => $this->visibleNotifications($actor)
                ->whereNull('read_at')
                ->count(),
        ]);
    }

    public function index(
        Request $request,
        AccessRequestService $accessRequests
    ) {
        $actor = $this->actor($request);
        $accessRequests->syncPendingNotificationsFor($actor);

        return NotificationResource::collection(
            $this->visibleNotifications($actor)
                ->latest()
                ->paginate()
        );
    }

    public function read(Request $request, string $notification)
    {
        $item = $this->visibleNotifications(
            $this->actor($request)
        )->whereKey($notification)->firstOrFail();

        $item->markAsRead();

        return new NotificationResource($item->fresh());
    }

    public function destroyAll(Request $request)
    {
        $actor = $this->actor($request);

        DB::transaction(function () use ($actor): void {
            $this->visibleNotifications($actor)
                ->reorder()
                ->chunkById(100, function ($items): void {
                    foreach ($items as $item) {
                        $this->dismissNotification($item);
                    }
                });
        });

        return response()->noContent();
    }

    public function destroy(Request $request, string $notification)
    {
        $item = $this->visibleNotifications(
            $this->actor($request)
        )->whereKey($notification)->firstOrFail();

        $this->dismissNotification($item);

        return response()->noContent();
    }
}