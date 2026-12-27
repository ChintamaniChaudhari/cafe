"""Admin router — Digital Menu template (categories, items, uploads, themes, settings)."""

import io
import logging
import os
import re
import uuid

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status
from PIL import Image
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.database import get_db
from app.core.dependencies import get_current_user, require_role
from app.core.storage import is_supabase_storage_configured, upload_to_supabase_storage
from app.core.themes import THEMES, resolve_theme_id
from app.models.menu import MenuCategory, MenuItem
from app.models.tenant import Tenant
from app.models.user import User, UserRole
from app.modules.admin.schemas import (
    CategoryCreate,
    CategoryUpdate,
    MenuItemCreate,
    MenuItemUpdate,
    TenantUpdate,
)

logger = logging.getLogger(__name__)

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
            raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(e))

    if settings.ENVIRONMENT == "production":
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Image storage is not configured on the server.",
        )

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
    stmt = (
        select(MenuCategory)
        .where(MenuCategory.tenant_id == current_user.tenant_id)
        .order_by(MenuCategory.sort_order, MenuCategory.name)
    )
    result = await db.execute(stmt)
    return {"status": "success", "data": result.scalars().all()}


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

    for key, value in body.model_dump(exclude_unset=True).items():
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
    """Delete a category (only if it has no active items)."""
    stmt = select(MenuCategory).where(
        MenuCategory.id == category_id,
        MenuCategory.tenant_id == current_user.tenant_id,
    )
    result = await db.execute(stmt)
    category = result.scalar_one_or_none()
    if not category:
        raise HTTPException(status_code=404, detail="Category not found.")

    items_stmt = select(func.count(MenuItem.id)).where(
        MenuItem.category_id == category_id,
        MenuItem.is_deleted == False,
    )
    item_count = (await db.execute(items_stmt)).scalar_one()
    if item_count > 0:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Cannot delete category: it still has {item_count} active item(s).",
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
    """Create a new menu item (scoped to current tenant)."""
    stmt = select(MenuCategory).where(
        MenuCategory.id == body.category_id,
        MenuCategory.tenant_id == current_user.tenant_id,
    )
    if not (await db.execute(stmt)).scalar_one_or_none():
        raise HTTPException(status_code=404, detail="Category not found.")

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
    item = (await db.execute(stmt)).scalar_one_or_none()
    if not item:
        raise HTTPException(status_code=404, detail="Menu item not found.")

    for key, value in body.model_dump(exclude_unset=True).items():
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
    item = (await db.execute(stmt)).scalar_one_or_none()
    if not item or item.is_deleted:
        raise HTTPException(status_code=404, detail="Menu item not found.")

    item.is_deleted = True
    item.is_available = False
    db.add(item)
    await db.commit()
    return {"status": "success"}


@router.get("/themes")
async def get_themes(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict:
    """Get all available themes and the tenant's active theme ID."""
    stmt = select(Tenant.theme_id).where(Tenant.id == current_user.tenant_id)
    active_theme_id = (await db.execute(stmt)).scalar_one_or_none() or "artisan_base"
    return {"status": "success", "data": THEMES, "active_theme_id": active_theme_id}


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
        raise HTTPException(status_code=400, detail="Invalid theme_id.")

    stmt = select(Tenant).where(Tenant.id == current_user.tenant_id)
    tenant = (await db.execute(stmt)).scalar_one_or_none()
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
    """Get current tenant business settings."""
    stmt = select(Tenant).where(Tenant.id == current_user.tenant_id)
    tenant = (await db.execute(stmt)).scalar_one_or_none()
    if not tenant:
        raise HTTPException(status_code=404, detail="Tenant not found.")
    return {
        "status": "success",
        "data": {
            "name": tenant.name,
            "currency_symbol": tenant.currency_symbol,
            "theme_id": tenant.theme_id,
            "mode": "menu_only",
            "gstin": tenant.gstin,
            "address": tenant.address,
            "phone": tenant.phone,
            "slug": tenant.slug,
        },
    }


@router.patch("/settings")
async def update_settings(
    body: TenantUpdate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict:
    """Update tenant business info."""
    stmt = select(Tenant).where(Tenant.id == current_user.tenant_id)
    tenant = (await db.execute(stmt)).scalar_one_or_none()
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
            "mode": "menu_only",
            "gstin": tenant.gstin,
            "address": tenant.address,
            "phone": tenant.phone,
            "slug": tenant.slug,
        },
    }
