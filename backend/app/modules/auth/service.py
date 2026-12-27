"""Auth service — business logic for authentication."""

import logging

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.security import create_jwt_token, verify_password, decode_jwt_token, hash_password
from app.models.user import User
from app.modules.auth.schemas import LoginRequest, TokenResponse

logger = logging.getLogger(__name__)


class AuthService:
    """Handles staff authentication and token generation."""

    def __init__(self, db: AsyncSession) -> None:
        self.db = db

    async def authenticate_user(self, request: LoginRequest) -> TokenResponse:
        """Authenticate staff user and return JWT.
        
        Supports both email-based and username-based login:
        - If the input looks like an email (contains @), look up by email.
        - Otherwise, look up by name (username) field.
        """
        identifier = request.email.strip()
        
        if "@" in identifier:
            # Email-based lookup
            stmt = select(User).where(User.email == identifier)
        else:
            # Username-based lookup (look up by User.name)
            stmt = select(User).where(User.name == identifier)
        
        result = await self.db.execute(stmt)
        user = result.scalar_one_or_none()

        if not user or not user.is_active:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid credentials or inactive user.",
            )

        if not verify_password(request.password, user.password_hash):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid credentials.",
            )

        token_data = {
            "sub": str(user.id),
            "email": user.email,
            "role": user.role.value,
            "tenant_id": str(user.tenant_id),
        }
        
        access_token = create_jwt_token(token_data)

        return TokenResponse(
            access_token=access_token,
            user={
                "id": str(user.id),
                "name": user.name,
                "email": user.email,
                "role": user.role.value,
            }
        )

    async def forgot_password(self, email: str) -> None:
        """Generate a reset token and log it to the console (mocking an email send)."""
        stmt = select(User).where(User.email == email)
        result = await self.db.execute(stmt)
        user = result.scalar_one_or_none()

        if not user or not user.is_active:
            # We silently return to prevent email enumeration
            return
            
        token_data = {
            "sub": str(user.id),
            "type": "password_reset"
        }
        
        # 15 minute expiration
        reset_token = create_jwt_token(token_data, expires_minutes=15)
        
        # MOCK EMAIL — only log token in non-production until an email provider is configured
        if settings.ENVIRONMENT == "production":
            logger.warning(
                "Password reset requested for %s, but no email provider is configured.",
                email,
            )
        else:
            logger.info(
                "DEV mock password reset for %s — token: %s",
                email,
                reset_token,
            )

    async def reset_password(self, token: str, new_password: str) -> None:
        """Reset the user's password using the token."""
        payload = decode_jwt_token(token)
        if not payload or payload.get("type") != "password_reset":
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid or expired reset token."
            )
            
        user_id = payload.get("sub")
        stmt = select(User).where(User.id == user_id)
        result = await self.db.execute(stmt)
        user = result.scalar_one_or_none()
        
        if not user or not user.is_active:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid user."
            )
            
        user.password_hash = hash_password(new_password)
        await self.db.commit()

