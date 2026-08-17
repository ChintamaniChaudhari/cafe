"""Auth router — staff JWT login."""

from fastapi import APIRouter, Depends, Request
from sqlalchemy.ext.asyncio import AsyncSession
from slowapi import Limiter
from slowapi.util import get_remote_address

limiter = Limiter(key_func=get_remote_address)

from app.core.database import get_db
from app.modules.auth.schemas import LoginRequest, TokenResponse, ForgotPasswordRequest, ResetPasswordRequest
from app.modules.auth.service import AuthService

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/login", response_model=TokenResponse)
@limiter.limit("10/minute")
async def login(
    request: Request,
    body: LoginRequest,
    db: AsyncSession = Depends(get_db)
) -> TokenResponse:
    """
    POST /api/v1/auth/login

    Staff login endpoint. Validates email/password and returns a JWT token.
    """
    service = AuthService(db)
    return await service.authenticate_user(body)


@router.post("/forgot-password")
@limiter.limit("5/minute")
async def forgot_password(
    request: Request,
    body: ForgotPasswordRequest,
    db: AsyncSession = Depends(get_db)
) -> dict:
    """
    POST /api/v1/auth/forgot-password
    
    Generates a password reset token. Mock implementation prints to console.
    """
    service = AuthService(db)
    await service.forgot_password(body.email)
    return {"status": "success", "message": "If an account exists, a reset token was generated."}


@router.post("/reset-password")
@limiter.limit("5/minute")
async def reset_password(
    request: Request,
    body: ResetPasswordRequest,
    db: AsyncSession = Depends(get_db)
) -> dict:
    """
    POST /api/v1/auth/reset-password
    
    Resets the password using a valid token.
    """
    service = AuthService(db)
    await service.reset_password(body.token, body.new_password)
    return {"status": "success", "message": "Password has been reset successfully."}
