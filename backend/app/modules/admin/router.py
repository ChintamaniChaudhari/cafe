"""Admin router — MVP endpoints for managing the menu."""

import logging
import re
import uuid

from fastapi import APIRouter, Depends, HTTPException, status, UploadFile, File
import os
import io
from PIL import Image
from sqlalchemy import select, func, desc
from sqlalchemy.orm import selectinload
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.database import get_db
from app.core.dependencies import get_current_user, require_role
from app.core.storage import is_supabase_storage_configured, upload_to_supabase_storage
from app.core.themes import THEMES, resolve_theme_id

logger = logging.getLogger(__name__)
from app.models.menu import MenuCategory, MenuItem
from app.models.order import Order, OrderItem
from app.models.dining_session import DiningSession, SessionStatus
from app.models.table import DiningTable
from app.models.tenant import Tenant
from app.models.user import User, UserRole
from app.core.security import hash_password
from app.models.feedback import Feedback
from app.modules.admin.schemas import CategoryCreate, CategoryUpdate, MenuItemCreate, MenuItemUpdate, TableCreate, StaffCreate, TenantUpdate

router = APIRouter(
    prefix="/admin",
    tags=["admin"],
    dependencies=[Depends(require_role([UserRole.ADMIN]))],
)


@router.post("/upload", status_code=status.HTTP_201_CREATED)
async def upload_image(
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
) -> dict:
    """Optimize and upload a menu image to Supabase Storage (local fallback in dev)."""
    MAX_SIZE = 5 * 1024 * 1024  # 5 MB
    FORMAT_MAP = {
        ".jpg": ("JPEG", "image/jpeg"),
        ".jpeg": ("JPEG", "image/jpeg"),
        ".png": ("PNG", "image/png"),
        ".webp": ("WEBP", "image/webp"),
        ".gif": ("GIF", "image/gif"),
    }

    if not file.content_type or not file.content_type.startswith("image/"):
        raise HTTPException(status_code=400, detail="File must be an image.")

    content = await file.read()
    if len(content) > MAX_SIZE:
        raise HTTPException(status_code=413, detail="Image must be smaller than 5 MB.")

    # Sanitize the filename to prevent path traversal
    safe_filename = os.path.basename(file.filename) if file.filename else "upload.webp"
    safe_filename = re.sub(r"[^a-zA-Z0-9_\-\.]", "_", safe_filename)
    stem, ext = os.path.splitext(safe_filename)
    ext = ext.lower()
    if ext not in FORMAT_MAP:
        ext = ".webp"
    safe_filename = f"{stem or 'upload'}{ext}"

    pil_format, content_type = FORMAT_MAP[ext]
    output_bytes = content

    try:
        image = Image.open(io.BytesIO(content))
        if pil_format == "JPEG" and image.mode in ("RGBA", "P"):
            image = image.convert("RGB")

        MAX_WIDTH = 800
        if image.width > MAX_WIDTH:
            ratio = MAX_WIDTH / float(image.width)
            new_height = int(float(image.height) * float(ratio))
            image = image.resize((MAX_WIDTH, new_height), Image.Resampling.LANCZOS)

        buf = io.BytesIO()
        save_kwargs = {"optimize": True}
        if pil_format in ("JPEG", "WEBP"):
            save_kwargs["quality"] = 85
        image.save(buf, format=pil_format, **save_kwargs)
        output_bytes = buf.getvalue()
    except Exception as e:
        logger.warning("Image optimization failed, uploading original bytes: %s", e)
        content_type = file.content_type or content_type

    filename = f"{uuid.uuid4()}_{safe_filename}"

    if is_supabase_storage_configured():
        object_path = f"{current_user.tenant_id}/{filename}"
        try:
            public_url = await upload_to_supabase_storage(
                object_path=object_path,
                data=output_bytes,
                content_type=content_type,
            )
            return {"url": public_url}
        except RuntimeError as e:
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail=str(e),
            )

    if settings.ENVIRONMENT == "production":
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Image storage is not configured on the server.",
        )

    # Local development fallback
    os.makedirs("app/static/images", exist_ok=True)
    filepath = os.path.join("app/static/images", filename)
    with open(filepath, "wb") as buffer:
        buffer.write(output_bytes)

    return {"url": f"/static/images/{filename}"}


@router.post("/categories", status_code=status.HTTP_201_CREATED)
async def create_category(
    body: CategoryCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict:
    """Create a new menu category."""
    category = MenuCategory(
        tenant_id=current_user.tenant_id,
        name=body.name,
        sort_order=body.sort_order,
    )
    db.add(category)
    await db.commit()
    await db.refresh(category)
    return {"status": "success", "data": category}


@router.get("/categories")
async def get_categories(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict:
    """Get all categories for this tenant."""
    stmt = select(MenuCategory).where(
        MenuCategory.tenant_id == current_user.tenant_id
    ).order_by(MenuCategory.sort_order, MenuCategory.name)
    result = await db.execute(stmt)
    categories = result.scalars().all()
    return {"status": "success", "data": categories}


@router.patch("/categories/{category_id}")
async def update_category(
    category_id: uuid.UUID,
    body: CategoryUpdate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict:
    """Rename or reorder a menu category."""
    stmt = select(MenuCategory).where(
        MenuCategory.id == category_id,
        MenuCategory.tenant_id == current_user.tenant_id,
    )
    result = await db.execute(stmt)
    category = result.scalar_one_or_none()
    if not category:
        raise HTTPException(status_code=404, detail="Category not found.")

    update_data = body.model_dump(exclude_unset=True)
    for key, value in update_data.items():
        setattr(category, key, value)
    db.add(category)
    await db.commit()
    await db.refresh(category)
    return {"status": "success", "data": category}


@router.delete("/categories/{category_id}")
async def delete_category(
    category_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict:
    """Delete a category (only if it has no non-deleted items)."""
    stmt = select(MenuCategory).where(
        MenuCategory.id == category_id,
        MenuCategory.tenant_id == current_user.tenant_id,
    )
    result = await db.execute(stmt)
    category = result.scalar_one_or_none()
    if not category:
        raise HTTPException(status_code=404, detail="Category not found.")

    # Guard: block deletion if it has active items
    items_stmt = select(func.count(MenuItem.id)).where(
        MenuItem.category_id == category_id,
        MenuItem.is_deleted == False,
    )
    items_res = await db.execute(items_stmt)
    item_count = items_res.scalar_one()
    if item_count > 0:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Cannot delete category: it still has {item_count} active item(s). Remove or move them first.",
        )

    await db.delete(category)
    await db.commit()
    return {"status": "success"}



@router.post("/items", status_code=status.HTTP_201_CREATED)
async def create_item(
    body: MenuItemCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict:
    """Create a new menu item."""
    # Verify category exists AND belongs to current user's tenant
    stmt = select(MenuCategory).where(
        MenuCategory.id == body.category_id,
        MenuCategory.tenant_id == current_user.tenant_id
    )
    result = await db.execute(stmt)
    if not result.scalar_one_or_none():
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Category not found.",
        )

    item = MenuItem(
        category_id=body.category_id,
        name=body.name,
        description=body.description,
        base_price=body.base_price,
        image_url=body.image_url,
        modifiers=body.modifiers or [],
        is_veg=body.is_veg,
    )
    db.add(item)
    await db.commit()
    await db.refresh(item)
    return {"status": "success", "data": item}


@router.patch("/items/{item_id}")
async def update_item(
    item_id: uuid.UUID,
    body: MenuItemUpdate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict:
    """Update a menu item (scoped to current tenant)."""
    stmt = (
        select(MenuItem)
        .join(MenuCategory, MenuItem.category_id == MenuCategory.id)
        .where(
            MenuItem.id == item_id,
            MenuItem.is_deleted == False,
            MenuCategory.tenant_id == current_user.tenant_id,
        )
    )
    result = await db.execute(stmt)
    item = result.scalar_one_or_none()

    if not item:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Menu item not found.",
        )

    update_data = body.model_dump(exclude_unset=True)
    for key, value in update_data.items():
        setattr(item, key, value)

    db.add(item)
    await db.commit()
    await db.refresh(item)
    return {"status": "success", "data": item}


@router.delete("/items/{item_id}")
async def delete_item(
    item_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict:
    """Soft delete a menu item (scoped to current tenant)."""
    stmt = (
        select(MenuItem)
        .join(MenuCategory, MenuItem.category_id == MenuCategory.id)
        .where(
            MenuItem.id == item_id,
            MenuCategory.tenant_id == current_user.tenant_id,
        )
    )
    result = await db.execute(stmt)
    item = result.scalar_one_or_none()

    if not item or item.is_deleted:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Menu item not found.",
        )

    item.is_deleted = True
    # Also set is_available to False just in case
    item.is_available = False
    
    db.add(item)
    await db.commit()
    return {"status": "success"}


@router.post("/sessions/{session_id}/close")
async def close_session(
    session_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict:
    """Admin marks a session as CLOSED (paid), scoped to current tenant."""
    from datetime import datetime, timezone

    stmt = (
        select(DiningSession)
        .join(DiningTable, DiningSession.table_id == DiningTable.id)
        .where(
            DiningSession.id == session_id,
            DiningTable.tenant_id == current_user.tenant_id,
        )
    )
    result = await db.execute(stmt)
    session = result.scalar_one_or_none()

    if not session:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Session not found.",
        )

    # Guard: block closing if any orders are still being prepared or ready
    active_orders_stmt = select(Order.id).where(
        Order.session_id == session_id,
        Order.status.in_(["RECEIVED", "PREPARING", "READY"])
    ).limit(1)
    active_orders_res = await db.execute(active_orders_stmt)
    if active_orders_res.scalar_one_or_none():
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Cannot close session: orders are still being prepared.",
        )

    session.status = SessionStatus.CLOSED
    session.closed_at = datetime.now(timezone.utc)

    # Mark table as free
    table_stmt = select(DiningTable).where(DiningTable.id == session.table_id)
    table_res = await db.execute(table_stmt)
    table = table_res.scalar_one_or_none()
    if table:
        table.is_occupied = False
        db.add(table)

    db.add(session)
    await db.commit()
    return {"status": "success"}


@router.get("/tables")
async def get_tables(db: AsyncSession = Depends(get_db)) -> dict:
    """Get all tables."""
    stmt = select(DiningTable).order_by(DiningTable.label)
    result = await db.execute(stmt)
    tables = result.scalars().all()
    return {"status": "success", "data": tables}

@router.post("/tables", status_code=status.HTTP_201_CREATED)
async def create_table(
    body: TableCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
) -> dict:
    """Create a new table."""
    import random
    import string
    
    # Generate unique shortcode
    while True:
        shortcode = ''.join(random.choices(string.ascii_uppercase + string.digits, k=6))
        stmt = select(DiningTable).where(DiningTable.qr_shortcode == shortcode)
        res = await db.execute(stmt)
        if not res.scalar_one_or_none():
            break

    table = DiningTable(
        tenant_id=current_user.tenant_id,
        label=body.label,
        qr_shortcode=shortcode,
    )
    db.add(table)
    await db.commit()
    await db.refresh(table)
    return {"status": "success", "data": table}

@router.delete("/tables/{table_id}")
async def delete_table(
    table_id: uuid.UUID,
    db: AsyncSession = Depends(get_db)
) -> dict:
    """Delete a table."""
    stmt = select(DiningTable).where(DiningTable.id == table_id)
    result = await db.execute(stmt)
    table = result.scalar_one_or_none()

    if not table:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Table not found.",
        )

    # Guard: block deletion if any active session references this table
    active_session_stmt = select(DiningSession.id).where(
        DiningSession.table_id == table_id,
        DiningSession.status.in_([SessionStatus.ACTIVE, SessionStatus.PAYMENT_PENDING])
    ).limit(1)
    active_session_res = await db.execute(active_session_stmt)
    if active_session_res.scalar_one_or_none():
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Cannot delete table: it has an active session.",
        )

    await db.delete(table)
    await db.commit()
    return {"status": "success"}


@router.get("/sessions")
async def get_active_sessions(db: AsyncSession = Depends(get_db)) -> dict:
    """Get all active and payment pending sessions with their total bill."""
    # Join DiningTable to get table label, join orders for total bill
    stmt = (
        select(
            DiningSession,
            DiningTable.label.label("table_label"),
            func.sum(Order.total_amount).label("total_bill")
        )
        .join(DiningTable, DiningSession.table_id == DiningTable.id)
        .outerjoin(Order, (Order.session_id == DiningSession.id) & (Order.status != 'CANCELED'))
        .where(DiningSession.status.in_([SessionStatus.ACTIVE, SessionStatus.PAYMENT_PENDING]))
        .group_by(DiningSession.id, DiningTable.label)
        .order_by(desc(DiningSession.opened_at))
    )
    result = await db.execute(stmt)
    rows = result.all()

    data = []
    for session, table_label, total_bill in rows:
        data.append({
            "id": str(session.id),
            "status": session.status,
            "opened_at": session.opened_at.isoformat(),
            "total_bill": float(total_bill or 0.0),
            "table_label": table_label or "Unknown",
        })

    return {"status": "success", "data": data}


@router.get("/analytics")
async def get_analytics(time_range: str = "this_week", db: AsyncSession = Depends(get_db)) -> dict:
    """Get high-level analytics for the admin dashboard with time range filtering."""
    from datetime import datetime, timedelta, timezone
    
    # Determine date filter based on time_range
    now = datetime.now(timezone.utc)
    if time_range == "today":
        start_date = now.replace(hour=0, minute=0, second=0, microsecond=0)
    elif time_range == "this_month":
        start_date = now - timedelta(days=30)
    elif time_range == "all_time":
        start_date = None
    else: # "this_week" default
        start_date = now - timedelta(days=7)

    def apply_date_filter(stmt, date_col=Order.created_at):
        if start_date is not None:
            return stmt.where(date_col >= start_date)
        return stmt

    # Total Revenue (sum of total_amount for SERVED and READY orders)
    revenue_stmt = apply_date_filter(select(func.sum(Order.total_amount)).where(
        Order.status.in_(['SERVED', 'READY'])
    ))
    revenue_res = await db.execute(revenue_stmt)
    total_revenue = float(revenue_res.scalar() or 0.0)

    # Total Orders (exclude canceled)
    total_orders_stmt = apply_date_filter(select(func.count(Order.id)).where(Order.status != 'CANCELED'))
    total_orders_res = await db.execute(total_orders_stmt)
    total_orders = total_orders_res.scalar() or 0

    # Active Orders (Doesn't need date filter, it's just currently active)
    active_orders_stmt = select(func.count(Order.id)).where(~Order.status.in_(['SERVED', 'CANCELED']))
    active_orders_res = await db.execute(active_orders_stmt)
    active_orders = active_orders_res.scalar() or 0

    # Popular Items (Top 5)
    popular_stmt = apply_date_filter(
        select(MenuItem.name, func.sum(OrderItem.quantity).label('total_sold'))
        .join(OrderItem, MenuItem.id == OrderItem.item_id)
        .join(Order, Order.id == OrderItem.order_id)
        .where(Order.status != 'CANCELED'),
        Order.created_at
    ).group_by(MenuItem.id).order_by(desc('total_sold')).limit(5)

    popular_res = await db.execute(popular_stmt)
    popular_items = [{"name": row.name, "sold": row.total_sold} for row in popular_res.all()]

    # Time-series: Daily revenue for the last 7 days
    now = datetime.now(timezone.utc)
    seven_days_ago = now - timedelta(days=7)
    
    # Cast created_at to Date to group by day
    # SQLite uses substr, but SQLAlchemy func.date() works for standard date formatting
    daily_revenue_stmt = apply_date_filter(
        select(
            func.date(Order.created_at).label('day'),
            func.sum(Order.total_amount).label('daily_total')
        )
        .where(Order.status.in_(['SERVED', 'READY']))
    ).group_by(func.date(Order.created_at)).order_by(func.date(Order.created_at))
    daily_revenue_res = await db.execute(daily_revenue_stmt)
    revenue_by_day = {str(row.day): row.daily_total for row in daily_revenue_res.all()}

    # Generate chart data based on time_range
    daily_revenue = []
    if time_range in ["this_week", "today"]:
        for i in range(7):
            d = (now - timedelta(days=6 - i)).date()
            date_str = str(d)
            daily_revenue.append({
                "date": date_str,
                "revenue": float(revenue_by_day.get(date_str, 0.0))
            })
    elif time_range == "this_month":
        for i in range(30):
            d = (now - timedelta(days=29 - i)).date()
            date_str = str(d)
            daily_revenue.append({
                "date": date_str,
                "revenue": float(revenue_by_day.get(date_str, 0.0))
            })
    else:
        # All time: just return the days that actually had revenue, sorted
        daily_revenue = [{"date": k, "revenue": float(v)} for k, v in sorted(revenue_by_day.items())]

    aov = round(total_revenue / total_orders, 2) if total_orders > 0 else 0.0

    return {
        "status": "success",
        "data": {
            "total_revenue": float(total_revenue),
            "total_orders": total_orders,
            "active_orders": active_orders,
            "average_order_value": aov,
            "popular_items": popular_items,
            "daily_revenue": daily_revenue
        }
    }


@router.get("/staff")
async def get_staff(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
) -> dict:
    """Get all staff accounts for this tenant."""
    stmt = select(User).where(User.tenant_id == current_user.tenant_id).order_by(User.name)
    result = await db.execute(stmt)
    staff = result.scalars().all()
    data = [
        # Use u.name as the canonical username (email is a mock internal field)
        {"id": str(u.id), "username": u.name, "role": u.role}
        for u in staff
    ]
    return {"status": "success", "data": data}


@router.post("/staff", status_code=status.HTTP_201_CREATED)
async def create_staff(
    body: StaffCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
) -> dict:
    """Create a new staff account."""
    try:
        role = UserRole(body.role)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid role. Must be ADMIN or KITCHEN.")

    # Check if username (stored in User.name) already exists for this tenant
    stmt = select(User).where(User.name == body.username, User.tenant_id == current_user.tenant_id)
    res = await db.execute(stmt)
    if res.scalar_one_or_none():
        raise HTTPException(status_code=400, detail="Username already exists.")

    # Generate a unique mock email for username-based login
    mock_email = f"{body.username.lower().replace(' ', '_')}@cafe.local"
    # Ensure email is globally unique
    email_check = select(User).where(User.email == mock_email)
    email_res = await db.execute(email_check)
    if email_res.scalar_one_or_none():
        mock_email = f"{body.username.lower()}_{str(current_user.tenant_id)[:8]}@cafe.local"

    new_user = User(
        tenant_id=current_user.tenant_id,
        name=body.username,
        email=mock_email,
        password_hash=hash_password(body.password),
        role=role,
    )
    db.add(new_user)
    await db.commit()
    await db.refresh(new_user)

    return {
        "status": "success",
        "data": {"id": str(new_user.id), "username": new_user.name, "role": new_user.role}
    }



@router.delete("/staff/{user_id}")
async def delete_staff(
    user_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
) -> dict:
    """Delete a staff account."""
    if user_id == current_user.id:
        raise HTTPException(status_code=400, detail="Cannot delete your own account.")

    stmt = select(User).where(User.id == user_id, User.tenant_id == current_user.tenant_id)
    res = await db.execute(stmt)
    user_to_delete = res.scalar_one_or_none()

    if not user_to_delete:
        raise HTTPException(status_code=404, detail="Staff account not found.")

    if user_to_delete.role == "ADMIN":
        # Check if this is the last admin
        count_stmt = select(func.count(User.id)).where(
            User.tenant_id == current_user.tenant_id,
            User.role == "ADMIN"
        )
        count_res = await db.execute(count_stmt)
        admin_count = count_res.scalar_one()
        
        if admin_count <= 1:
            raise HTTPException(status_code=400, detail="Cannot delete the last admin account.")

    await db.delete(user_to_delete)
    await db.commit()
    return {"status": "success"}


@router.get("/feedback")
async def get_feedback(
    skip: int = 0,
    limit: int = 50,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user)
) -> dict:
    """Get all feedback for this tenant."""
    # First get total count and average rating
    count_stmt = select(func.count(Feedback.id), func.avg(Feedback.rating)).where(Feedback.tenant_id == current_user.tenant_id)
    count_res = await db.execute(count_stmt)
    total_count, average_rating = count_res.one()

    # Get paginated data
    stmt = (
        select(Feedback, DiningSession.id.label("session_id"), DiningTable.label.label("table_label"))
        .outerjoin(DiningSession, Feedback.session_id == DiningSession.id)
        .outerjoin(DiningTable, DiningSession.table_id == DiningTable.id)
        .where(Feedback.tenant_id == current_user.tenant_id)
        .order_by(desc(Feedback.created_at))
        .offset(skip)
        .limit(limit)
    )
    res = await db.execute(stmt)
    rows = res.all()
    
    data = []
    for f, sid, table_label in rows:
        data.append({
            "id": str(f.id),
            "session_id": str(sid) if sid else None,
            "table_label": table_label or "Unknown Table",
            "rating": f.rating,
            "comment": f.comment,
            "created_at": f.created_at.isoformat()
        })
    return {
        "status": "success", 
        "data": data,
        "total": total_count or 0,
        "average_rating": float(average_rating) if average_rating else 0.0
    }


@router.get("/orders")
async def get_orders(
    skip: int = 0,
    limit: int = 50,
    session_id: uuid.UUID | None = None,
    db: AsyncSession = Depends(get_db)
) -> dict:
    """Get all orders with their items for the admin history view."""
    
    # First get total count
    count_stmt = select(func.count(Order.id))
    if session_id:
        count_stmt = count_stmt.where(Order.session_id == session_id)
        
    count_res = await db.execute(count_stmt)
    total_count = count_res.scalar() or 0

    stmt = select(Order).order_by(desc(Order.created_at))
    if session_id:
        stmt = stmt.where(Order.session_id == session_id)
        
    stmt = stmt.offset(skip).limit(limit)
    
    result = await db.execute(stmt)
    orders = result.scalars().all()
    
    order_ids = [o.id for o in orders]
    if not order_ids:
        return {"status": "success", "data": []}

    # Fetch all items for these orders
    items_stmt = select(OrderItem).where(OrderItem.order_id.in_(order_ids))
    items_res = await db.execute(items_stmt)
    all_order_items = items_res.scalars().all()

    # Group items by order_id
    items_by_order = {o_id: [] for o_id in order_ids}
    for item in all_order_items:
        items_by_order[item.order_id].append(item)

    # Map item_id to name for the frontend
    item_ids = {item.item_id for item in all_order_items}
    if item_ids:
        items_stmt = select(MenuItem.id, MenuItem.name).where(MenuItem.id.in_(item_ids))
        items_res = await db.execute(items_stmt)
        item_names = {row.id: row.name for row in items_res.all()}
    else:
        item_names = {}
        
    # We need session -> table map for the table_label
    from app.models.dining_session import DiningSession
    from app.models.table import DiningTable
    session_ids = [o.session_id for o in orders]
    tables_map = {}
    if session_ids:
        sess_stmt = select(DiningSession.id, DiningTable.label).join(DiningTable, DiningSession.table_id == DiningTable.id).where(DiningSession.id.in_(session_ids))
        sess_res = await db.execute(sess_stmt)
        tables_map = {row.id: row.label for row in sess_res.all()}

    serialized_orders = []
    for order in orders:
        serialized_orders.append({
            "id": str(order.id),
            "order_number": order.order_number,
            "status": order.status,
            "total_amount": float(order.total_amount),
            "items": [
                {
                    "id": str(item.id),
                    "item_id": str(item.item_id),
                    "name": item_names.get(item.item_id, "Unknown"),
                    "quantity": item.quantity,
                    "unit_price": float(item.unit_price),
                    "item_notes": item.item_notes,
                    "selected_modifiers": item.selected_modifiers,
                }
                for item in items_by_order[order.id]
            ],
            "table_label": tables_map.get(order.session_id, "Unknown"),
            "created_at": order.created_at.isoformat()
        })

    return {
        "status": "success", 
        "data": serialized_orders,
        "total": total_count,
        "skip": skip,
        "limit": limit
    }


@router.get("/themes")
async def get_themes(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict:
    """Get all available themes and the tenant's active theme ID."""
    stmt = select(Tenant.theme_id).where(Tenant.id == current_user.tenant_id)
    result = await db.execute(stmt)
    active_theme_id = result.scalar_one_or_none() or "artisan_base"
    return {
        "status": "success",
        "data": THEMES,
        "active_theme_id": active_theme_id,
    }


@router.put("/theme")
async def update_theme(
    body: dict,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict:
    """Persist the active theme ID for the current tenant in Postgres."""
    theme_id = resolve_theme_id(
        theme_id=body.get("theme_id"),
        filename=body.get("filename"),
    )
    if not theme_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid theme_id.",
        )

    stmt = select(Tenant).where(Tenant.id == current_user.tenant_id)
    result = await db.execute(stmt)
    tenant = result.scalar_one_or_none()
    if not tenant:
        raise HTTPException(status_code=404, detail="Tenant not found.")

    tenant.theme_id = theme_id
    db.add(tenant)
    await db.commit()
    await db.refresh(tenant)
    return {"status": "success", "theme_id": tenant.theme_id}


@router.get("/settings")
async def get_settings(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict:
    """Get current tenant business settings (name, GST, address, phone, currency, theme)."""
    stmt = select(Tenant).where(Tenant.id == current_user.tenant_id)
    result = await db.execute(stmt)
    tenant = result.scalar_one_or_none()
    if not tenant:
        raise HTTPException(status_code=404, detail="Tenant not found.")
    return {
        "status": "success",
        "data": {
            "name": tenant.name,
            "currency_symbol": tenant.currency_symbol,
            "theme_id": tenant.theme_id,
            "mode": tenant.mode,
            "gstin": tenant.gstin,
            "address": tenant.address,
            "phone": tenant.phone,
            "slug": tenant.slug,
        }
    }


@router.patch("/settings")
async def update_settings(
    body: TenantUpdate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict:
    """Update tenant business info: name, GST, address, phone, currency, theme."""
    stmt = select(Tenant).where(Tenant.id == current_user.tenant_id)
    result = await db.execute(stmt)
    tenant = result.scalar_one_or_none()
    if not tenant:
        raise HTTPException(status_code=404, detail="Tenant not found.")

    update_data = body.model_dump(exclude_unset=True)
    if "theme_id" in update_data:
        resolved = resolve_theme_id(theme_id=update_data["theme_id"])
        if not resolved:
            raise HTTPException(status_code=400, detail="Invalid theme_id.")
        update_data["theme_id"] = resolved

    for key, value in update_data.items():
        setattr(tenant, key, value)

    db.add(tenant)
    await db.commit()
    await db.refresh(tenant)

    return {
        "status": "success",
        "data": {
            "name": tenant.name,
            "currency_symbol": tenant.currency_symbol,
            "theme_id": tenant.theme_id,
            "mode": tenant.mode,
            "gstin": tenant.gstin,
            "address": tenant.address,
            "phone": tenant.phone,
        }
    }
