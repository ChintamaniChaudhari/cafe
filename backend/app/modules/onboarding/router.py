import uuid
import re
from datetime import timedelta

from fastapi import APIRouter, Depends, HTTPException, status, Response
from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import select

from app.core.database import get_db
from app.core.config import settings
from app.core.security import create_jwt_token, hash_password
from app.models.tenant import Tenant
from app.models.user import User, UserRole
from app.modules.onboarding.schemas import SetupRequest

router = APIRouter(prefix="/onboarding", tags=["onboarding"])

@router.get("/status")
async def get_setup_status(db: AsyncSession = Depends(get_db)):
    """Check if the system requires first-time setup (no tenants exist)."""
    stmt = select(Tenant.id).limit(1)
    res = await db.execute(stmt)
    has_tenant = res.scalar_one_or_none() is not None
    return {"setup_required": not has_tenant}

@router.post("/setup")
async def setup_system(body: SetupRequest, response: Response, db: AsyncSession = Depends(get_db)):
    """
    Perform first-time setup: creates the first tenant and admin user.
    Blocks if a tenant already exists.
    """
    # 1. Guard against multiple setups
    stmt = select(Tenant.id).limit(1)
    res = await db.execute(stmt)
    if res.scalar_one_or_none() is not None:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="System is already set up. Cannot run setup again."
        )

    # 2. Validate input
    if not body.cafe_name.strip() or not body.admin_username.strip() or not body.admin_password.strip():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="All fields are required."
        )

    if len(body.admin_password) < 6:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Password must be at least 6 characters long."
        )

    # 3. Create Tenant
    slug = re.sub(r'[^a-z0-9]', '', body.cafe_name.lower()) or "cafe"
    tenant_id = uuid.uuid4()
    tenant = Tenant(
        id=tenant_id,
        name=body.cafe_name.strip(),
        slug=slug,
        currency_symbol=body.currency.strip() or "₹",
        mode="menu_only",
    )
    db.add(tenant)

    admin_user = User(
        tenant_id=tenant_id,
        email=body.admin_username.strip().lower(),
        name="Admin",
        password_hash=hash_password(body.admin_password),
        role=UserRole.ADMIN
    )
    db.add(admin_user)
    
    await db.commit()
    await db.refresh(admin_user)

    # 5. Log them in automatically
    access_token_expires = timedelta(minutes=settings.JWT_EXPIRATION_MINUTES)
    access_token = create_jwt_token(
        data={"sub": str(admin_user.id)}, expires_minutes=settings.JWT_EXPIRATION_MINUTES
    )

    is_production = settings.ENVIRONMENT == "production"
    response.set_cookie(
        key="access_token",
        value=f"Bearer {access_token}",
        httponly=True,
        samesite="none" if is_production else "lax",
        secure=is_production,
        max_age=settings.JWT_EXPIRATION_MINUTES * 60,
    )

    return {
        "status": "success", 
        "message": "Setup complete",
        "access_token": access_token,
        "token_type": "bearer",
        "user": {
            "id": str(admin_user.id),
            "name": admin_user.name,
            "role": admin_user.role
        }
    }
