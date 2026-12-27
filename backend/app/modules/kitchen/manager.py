"""
Tenant- and session-scoped WebSocket connection manager.

Manages:
- Staff Kitchen Display System (KDS) sockets grouped by `tenant_id`
- Customer order-status sockets grouped by `session_id`

Subscribes to ORDER_CREATED and ORDER_STATUS_CHANGED events from the event bus
and routes each event ONLY to authorized connections for that tenant/session.
"""

import json
import logging
from typing import Any

from fastapi import WebSocket

from app.core.events import EventType, event_bus

logger = logging.getLogger(__name__)


class KitchenConnectionManager:
    """Manages tenant-scoped KDS and session-scoped customer WebSocket connections."""

    def __init__(self) -> None:
        self.kitchen_connections: dict[str, list[WebSocket]] = {}
        self.session_connections: dict[str, list[WebSocket]] = {}

    async def connect_kitchen(self, websocket: WebSocket, tenant_id: str) -> None:
        """Accept and register a staff KDS WebSocket for a specific tenant."""
        await websocket.accept()
        self.kitchen_connections.setdefault(tenant_id, []).append(websocket)
        logger.info(
            "Kitchen WS connected (tenant=%s). Total for tenant: %d",
            tenant_id,
            len(self.kitchen_connections[tenant_id]),
        )

    def disconnect_kitchen(self, websocket: WebSocket, tenant_id: str) -> None:
        """Remove a disconnected KDS client."""
        conns = self.kitchen_connections.get(tenant_id)
        if not conns:
            return
        if websocket in conns:
            conns.remove(websocket)
        if not conns:
            self.kitchen_connections.pop(tenant_id, None)
        logger.info("Kitchen WS disconnected (tenant=%s).", tenant_id)

    async def connect_session(self, websocket: WebSocket, session_id: str) -> None:
        """Accept and register a customer WebSocket for a specific dining session."""
        await websocket.accept()
        self.session_connections.setdefault(session_id, []).append(websocket)
        logger.info(
            "Session WS connected (session=%s). Total for session: %d",
            session_id,
            len(self.session_connections[session_id]),
        )

    def disconnect_session(self, websocket: WebSocket, session_id: str) -> None:
        """Remove a disconnected customer session client."""
        conns = self.session_connections.get(session_id)
        if not conns:
            return
        if websocket in conns:
            conns.remove(websocket)
        if not conns:
            self.session_connections.pop(session_id, None)
        logger.info("Session WS disconnected (session=%s).", session_id)

    async def _send_to_group(
        self,
        groups: dict[str, list[WebSocket]],
        key: str,
        message: str,
    ) -> None:
        conns = groups.get(key)
        if not conns:
            return

        disconnected: list[WebSocket] = []
        for connection in list(conns):
            try:
                await connection.send_text(message)
            except Exception:
                logger.warning("Failed to send WS message (key=%s), removing.", key)
                disconnected.append(connection)

        for conn in disconnected:
            if conn in conns:
                conns.remove(conn)
        if not conns:
            groups.pop(key, None)

    async def broadcast(self, data: dict[str, Any]) -> None:
        """
        Route an order event ONLY to matching tenant KDS sockets and
        matching customer session sockets. Strips internal routing keys
        before serializing to clients.
        """
        tenant_id = data.get("tenant_id")
        session_id = data.get("session_id")

        public_payload = {
            k: v for k, v in data.items() if k not in ("tenant_id", "session_id")
        }
        message = json.dumps(public_payload)

        if tenant_id:
            await self._send_to_group(self.kitchen_connections, str(tenant_id), message)
        else:
            logger.warning("Order event missing tenant_id; skipping kitchen broadcast.")

        if session_id:
            await self._send_to_group(self.session_connections, str(session_id), message)

    async def _handle_order_event(self, data: dict[str, Any]) -> None:
        """Event bus handler: route order events to scoped WS groups."""
        await self.broadcast(data)

    def register_event_handlers(self) -> None:
        """Subscribe to order events on the event bus."""
        event_bus.subscribe(EventType.ORDER_CREATED, self._handle_order_event)
        event_bus.subscribe(EventType.ORDER_STATUS_CHANGED, self._handle_order_event)
        logger.info("Scoped WebSocket manager subscribed to order events.")


# Singleton manager instance
kitchen_manager = KitchenConnectionManager()
