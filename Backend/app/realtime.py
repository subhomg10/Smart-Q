"""In-process WebSocket broadcaster for one SMART-Q API instance.

For a single-process local demo this keeps the public display, citizen portal,
and operator console in sync immediately after a queue transaction commits.
For multiple backend instances, move this small hub to Redis Pub/Sub.
"""

from __future__ import annotations

import asyncio
from collections import defaultdict
from typing import Any

from fastapi import WebSocket


class QueueEventHub:
    def __init__(self) -> None:
        self._connections: dict[tuple[str, str, str], set[WebSocket]] = defaultdict(set)
        self._lock = asyncio.Lock()

    async def connect(self, channel: str, service_id: str, location_id: str, socket: WebSocket) -> None:
        await socket.accept()
        async with self._lock:
            self._connections[(channel, service_id, location_id)].add(socket)
        print(
            f"[SMART-Q][WS] Connected · channel={channel} · service={service_id} · location={location_id}",
            flush=True,
        )

    async def disconnect(self, channel: str, service_id: str, location_id: str, socket: WebSocket) -> None:
        async with self._lock:
            group = self._connections.get((channel, service_id, location_id))
            if group is not None:
                group.discard(socket)
                if not group:
                    self._connections.pop((channel, service_id, location_id), None)
        print(f"[SMART-Q][WS] Disconnected · channel={channel} · service={service_id}", flush=True)

    async def broadcast(
        self,
        channel: str,
        service_id: str,
        location_id: str,
        event: dict[str, Any],
    ) -> None:
        key = (channel, service_id, location_id)
        async with self._lock:
            sockets = list(self._connections.get(key, set()))
        if not sockets:
            return
        stale: list[WebSocket] = []
        for socket in sockets:
            try:
                await socket.send_json(event)
            except Exception:
                stale.append(socket)
        if stale:
            async with self._lock:
                current = self._connections.get(key, set())
                for socket in stale:
                    current.discard(socket)
                if not current:
                    self._connections.pop(key, None)

    async def broadcast_queue_change(
        self,
        service_id: str,
        location_id: str,
        queue_version: int,
        summary: dict[str, Any],
    ) -> None:
        event = {
            "event_type": "queue.updated",
            "service_id": service_id,
            "queue_version": queue_version,
            "data": summary,
        }
        await self.broadcast("queue", service_id, location_id, event)
        await self.broadcast("admin", service_id, location_id, event)

    async def broadcast_counter_change(
        self,
        service_id: str,
        location_id: str,
        counter: dict[str, Any],
    ) -> None:
        event = {
            "event_type": "counter.updated",
            "data": {
                "counter_id": counter["counter_id"],
                "counter_name": counter["name"],
                "status": counter["status"],
            },
        }
        await self.broadcast("admin", service_id, location_id, event)


queue_event_hub = QueueEventHub()
