"""Orders service — business logic for order creation and status transitions."""

import logging
import uuid

from fastapi import HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.events import EventType, event_bus
from app.models.order import OrderStatus, validate_transition, InvalidTransitionError
from app.modules.menu.service import MenuService
from app.modules.orders.repository import OrderRepository
from app.modules.orders.schemas import CreateOrderRequest
from app.modules.orders.utils import build_order_event_payload

logger = logging.getLogger(__name__)


class OrderService:
    """Handles order creation (with price snapshots) and status transitions."""


    async def get_session_orders(self, session_id: uuid.UUID) -> dict:
        orders = await self.repo.get_orders_for_session(session_id)
        
        data = []
        for o in orders:
            items_data = []
            for item in o.items:
                items_data.append({
                    "id": str(item.id),
                    "name": item.menu_item.name if item.menu_item else "Unknown Item",
                    "quantity": item.quantity,
                    "unit_price": float(item.unit_price),
                    "notes": item.item_notes,
                    "selected_modifiers": item.selected_modifiers
                })
            
            data.append({
                "id": str(o.id),
                "order_number": o.order_number,
                "status": o.status,
                "subtotal": float(o.subtotal),
                "tax_amount": float(o.tax_amount),
                "total_amount": float(o.total_amount),
                "created_at": o.created_at.isoformat(),
                "items": items_data
            })
            
        return {"status": "success", "data": data}

    def __init__(self, db: AsyncSession) -> None:
        self.db = db
        self.repo = OrderRepository(db)
        self.menu_service = MenuService(db)  # No-Join Rule: call menu service for prices

    async def create_order(
        self, session_id: uuid.UUID, request: CreateOrderRequest
    ) -> dict:
        """
        Create a new order.

        1. Snapshot prices from the menu engine (No-Join Rule).
        2. Compute total server-side (never trust frontend).
        3. Create Order + OrderItems.
        4. Publish ORDER_CREATED event for KDS broadcast.
        """
        from app.models.dining_session import DiningSession, SessionStatus
        from sqlalchemy import select
        
        # 0. Check session status
        stmt = select(DiningSession).where(DiningSession.id == session_id)
        res = await self.db.execute(stmt)
        session = res.scalar_one_or_none()
        
        if not session or session.status != SessionStatus.ACTIVE:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Cannot place order. Session is not active."
            )

        # 1. Snapshot prices and validate items
        items_with_prices = []
        subtotal = 0.0

        for item_req in request.items:
            menu_item = await self.menu_service.get_item(item_req.item_id)
            if not menu_item:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=f"Menu item {item_req.item_id} is not available.",
                )

            # Compute price based on base_price + any valid selected modifiers
            price = float(menu_item.base_price)
            valid_modifiers = []
            if item_req.selected_modifiers:
                # Modifiers defined on the menu item
                item_modifiers = menu_item.modifiers or []
                for req_mod in item_req.selected_modifiers:
                    # check if req_mod matches an available modifier
                    for allowed_mod in item_modifiers:
                        if allowed_mod.get("name") == req_mod.get("name"):
                            price += float(allowed_mod.get("price", 0))
                            valid_modifiers.append({
                                "name": allowed_mod.get("name"),
                                "price": float(allowed_mod.get("price", 0))
                            })
                            break

            line_total = price * item_req.quantity
            subtotal += line_total

            items_with_prices.append(
                {
                    "item_id": item_req.item_id,
                    "quantity": item_req.quantity,
                    "unit_price": price,
                    "notes": item_req.notes,
                    "selected_modifiers": valid_modifiers,
                }
            )

        # 2. Get next order number
        order_number = await self.repo.get_next_order_number(session_id)

        # Calculate tax (5% flat rate for MVP) and final total
        tax_amount = round(subtotal * 0.05, 2)
        discount_amount = 0.0
        total = subtotal + tax_amount - discount_amount

        # 3. Create order
        order = await self.repo.create_order(
            session_id=session_id,
            order_number=order_number,
            subtotal=subtotal,
            tax_amount=tax_amount,
            discount_amount=discount_amount,
            total_amount=total,
            items=items_with_prices,
        )

        # 4. Fetch related data for the event payload using optimized helper
        payloads = await build_order_event_payload(self.db, [order], EventType.ORDER_CREATED.value)
        event_data = payloads[0] if payloads else {}

        # 5. Publish ORDER_CREATED event
        await event_bus.publish(EventType.ORDER_CREATED, event_data)

        logger.info(
            "Order #%d created for table %s (total: %.2f)",
            order.order_number,
            event_data.get("data", {}).get("table_label", "Unknown"),
            total,
        )

        return event_data

    async def update_order_status(
        self,
        order_id: uuid.UUID,
        new_status_str: str,
        tenant_id: uuid.UUID | None = None,
    ) -> dict:
        """
        Transition an order to a new status.

        Validates tenant ownership & state machine, updates the DB, and
        publishes ORDER_STATUS_CHANGED for scoped WS broadcast.
        """
        from app.models.dining_session import DiningSession
        from app.models.table import DiningTable
        from sqlalchemy import select

        # Parse target status
        try:
            new_status = OrderStatus(new_status_str)
        except ValueError:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Invalid status: {new_status_str}",
            )

        # Fetch current order
        order = await self.repo.get_order_by_id(order_id)
        if not order:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Order not found.",
            )

        # Fetch session & table (and enforce tenant ownership)
        session_result = await self.db.execute(
            select(DiningSession).where(DiningSession.id == order.session_id)
        )
        dining_session = session_result.scalar_one_or_none()
        table = None
        if dining_session:
            table_result = await self.db.execute(
                select(DiningTable).where(DiningTable.id == dining_session.table_id)
            )
            table = table_result.scalar_one_or_none()

        if tenant_id is not None and (not table or table.tenant_id != tenant_id):
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Order not found.",
            )

        # Validate state transition
        try:
            validate_transition(order.status, new_status)
        except InvalidTransitionError as e:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=str(e),
            )

        # Update
        updated = await self.repo.update_status(order_id, new_status)
        table_label = table.label if table else "Unknown"

        # Publish scoped event
        event_data = {
            "event": EventType.ORDER_STATUS_CHANGED.value,
            "tenant_id": str(table.tenant_id) if table else None,
            "session_id": str(order.session_id),
            "data": {
                "order_id": str(order_id),
                "order_number": updated.order_number if updated else 0,
                "table_label": table_label,
                "status": new_status.value,
                "previous_status": order.status.value if order else "UNKNOWN",
            },
        }
        await event_bus.publish(EventType.ORDER_STATUS_CHANGED, event_data)

        logger.info(
            "Order %s transitioned to %s",
            order_id,
            new_status.value,
        )

        return {k: v for k, v in event_data.items() if k not in ("tenant_id", "session_id")}
