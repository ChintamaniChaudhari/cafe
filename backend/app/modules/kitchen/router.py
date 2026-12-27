"""Kitchen & customer session WebSocket routers (authenticated & tenant-scoped)."""

import json
import logging
import uuid

from fastapi import APIRouter, WebSocket, WebSocketDisconnect

from app.core.config import settings
from app.core.database import async_session_factory
from app.core.modes import is_menu_only_tenant
from app.core.security import decode_jwt_token
from app.modules.kitchen.manager import kitchen_manager
from app.modules.orders.repository import OrderRepository
from app.modules.orders.utils import build_order_event_payload

logger = logging.getLogger(__name__)

router = APIRouter(tags=["kitchen"])


@router.websocket("/ws/kitchen")
async def kitchen_websocket(websocket: WebSocket) -> None:
    """
    WS /api/v1/ws/kitchen?token=<staff_jwt>

    Authenticated, tenant-scoped Kitchen Display System endpoint.
    Requires a valid ADMIN or KITCHEN JWT token with a tenant_id claim.
    """
    token = websocket.query_params.get("token")
    if not token:
        await websocket.close(code=1008, reason="Authentication required.")
        return

    payload = decode_jwt_token(token)
    if not payload or payload.get("role") not in ("ADMIN", "KITCHEN"):
        await websocket.close(code=1008, reason="Invalid or unauthorized token.")
        return

    tenant_id_str = payload.get("tenant_id")
    if not tenant_id_str:
        await websocket.close(code=1008, reason="Token missing tenant scope.")
        return

    try:
        tenant_id = uuid.UUID(str(tenant_id_str))
    except ValueError:
        await websocket.close(code=1008, reason="Invalid tenant scope.")
        return

    async with async_session_factory() as db:
        if await is_menu_only_tenant(db, tenant_id):
            await websocket.close(
                code=1008,
                reason="Kitchen Display disabled on Digital Menu plan.",
            )
            return

    tenant_key = str(tenant_id)
    await kitchen_manager.connect_kitchen(websocket, tenant_key)

    try:
        async with async_session_factory() as db:
            repo = OrderRepository(db)
            active_orders = await repo.get_active_orders(tenant_id=tenant_id)
            orders_data = await build_order_event_payload(
                db, active_orders, "ORDER_CREATED"
            )
            # Strip internal routing keys before sending
            sanitized = [
                {k: v for k, v in p.items() if k not in ("tenant_id", "session_id")}
                for p in orders_data
            ]
            if sanitized:
                await websocket.send_text(
                    json.dumps({"event": "INITIAL_ORDERS", "orders": sanitized})
                )

        while True:
            data = await websocket.receive_text()
            logger.debug("Kitchen WS received (tenant=%s): %s", tenant_key, data)

    except WebSocketDisconnect:
        kitchen_manager.disconnect_kitchen(websocket, tenant_key)
    except Exception as e:
        logger.error("Kitchen WS error (tenant=%s): %s", tenant_key, e)
        kitchen_manager.disconnect_kitchen(websocket, tenant_key)


@router.websocket("/ws/session")
async def session_websocket(websocket: WebSocket) -> None:
    """
    WS /api/v1/ws/session

    Customer order-status WebSocket scoped strictly to the HTTP-only
    cafeos_session cookie. Only receives events for that dining session.
    """
    session_id_str = websocket.cookies.get(settings.SESSION_COOKIE_NAME)
    if not session_id_str:
        await websocket.close(code=1008, reason="No active session.")
        return

    try:
        session_id = uuid.UUID(session_id_str)
    except ValueError:
        await websocket.close(code=1008, reason="Invalid session cookie.")
        return

    session_key = str(session_id)
    await kitchen_manager.connect_session(websocket, session_key)

    try:
        async with async_session_factory() as db:
            repo = OrderRepository(db)
            session_orders = await repo.get_orders_for_session(session_id)
            orders_data = await build_order_event_payload(
                db, session_orders, "ORDER_CREATED"
            )
            sanitized = [
                {k: v for k, v in p.items() if k not in ("tenant_id", "session_id")}
                for p in orders_data
            ]
            if sanitized:
                await websocket.send_text(
                    json.dumps({"event": "INITIAL_ORDERS", "orders": sanitized})
                )

        while True:
            data = await websocket.receive_text()
            logger.debug("Session WS received (session=%s): %s", session_key, data)

    except WebSocketDisconnect:
        kitchen_manager.disconnect_session(websocket, session_key)
    except Exception as e:
        logger.error("Session WS error (session=%s): %s", session_key, e)
        kitchen_manager.disconnect_session(websocket, session_key)
