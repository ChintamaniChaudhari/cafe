"""
CafeOS application configuration.

Loaded from environment variables (injected by Docker Compose).
Uses pydantic-settings for validation and type coercion.
"""

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application settings loaded from environment variables."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
    )

    # ── Database ──────────────────────────────────────────────
    DATABASE_URL: str = (
        "postgresql+psycopg://cafeos_admin:cafeos_secure_password@localhost:5432/cafeos_dev"
    )

    from pydantic import field_validator

    @field_validator("DATABASE_URL", mode="after")
    @classmethod
    def fix_postgres_url(cls, v: str) -> str:
        if v and v.startswith("postgresql://"):
            return v.replace("postgresql://", "postgresql+psycopg://", 1)
        return v

    # ── Security ──────────────────────────────────────────────
    SECRET_KEY: str = "local_development_jwt_secret_key_12345"
    JWT_ALGORITHM: str = "HS256"
    JWT_EXPIRATION_MINUTES: int = 480  # 8 hours for staff tokens

    # ── Session Cookie ────────────────────────────────────────
    SESSION_COOKIE_NAME: str = "cafeos_session"
    SESSION_COOKIE_MAX_AGE: int = 86400  # 24 hours

    # ── CORS ──────────────────────────────────────────────────
    FRONTEND_URL: str | None = None

    @field_validator("FRONTEND_URL", "SUPABASE_URL", mode="after")
    @classmethod
    def strip_trailing_slash(cls, v: str | None) -> str | None:
        if v:
            return v.strip().rstrip("/")
        return v

    @property
    def cors_origins(self) -> list[str]:
        origins = [
            "http://localhost:5173",
            "http://localhost:3000",
            "http://127.0.0.1:5173"
        ]
        if self.FRONTEND_URL:
            origins.append(self.FRONTEND_URL)
        return origins

    # ── Supabase Storage (Menu Images) ───────────────────────
    SUPABASE_URL: str | None = None
    SUPABASE_SERVICE_ROLE_KEY: str | None = None
    SUPABASE_STORAGE_BUCKET: str = "menu-images"

    # ── Application ───────────────────────────────────────────
    APP_NAME: str = "CafeOS"
    APP_VERSION: str = "1.0.0-MVP"
    DEBUG: bool = True
    ENVIRONMENT: str = "development"  # Set to "production" in prod env


# Singleton instance
settings = Settings()
