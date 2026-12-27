"""Supabase Storage upload helper for persistent media assets."""

import logging

import httpx

from app.core.config import settings

logger = logging.getLogger(__name__)


def is_supabase_storage_configured() -> bool:
    """Return True when Supabase Storage credentials are configured."""
    return bool(
        settings.SUPABASE_URL
        and settings.SUPABASE_SERVICE_ROLE_KEY
        and settings.SUPABASE_STORAGE_BUCKET
    )


def _auth_headers(api_key: str) -> dict[str, str]:
    """Build headers supporting both opaque sb_secret_ keys and legacy service_role JWTs."""
    headers = {"apikey": api_key}
    if api_key.count(".") == 2:
        headers["Authorization"] = f"Bearer {api_key}"
    return headers


async def upload_to_supabase_storage(
    object_path: str,
    data: bytes,
    content_type: str,
) -> str:
    """Upload bytes to Supabase Storage and return the public object URL."""
    base_url = (settings.SUPABASE_URL or "").rstrip("/")
    api_key = (settings.SUPABASE_SERVICE_ROLE_KEY or "").strip()
    bucket = settings.SUPABASE_STORAGE_BUCKET.strip("/")

    upload_url = f"{base_url}/storage/v1/object/{bucket}/{object_path}"
    headers = {
        **_auth_headers(api_key),
        "Content-Type": content_type,
        "x-upsert": "true",
    }

    async with httpx.AsyncClient(timeout=20.0) as client:
        response = await client.post(upload_url, content=data, headers=headers)

    if response.status_code not in (200, 201):
        logger.error(
            "Supabase Storage upload failed (%s): %s",
            response.status_code,
            response.text,
        )
        raise RuntimeError(
            f"Storage upload failed with status {response.status_code}."
        )

    return f"{base_url}/storage/v1/object/public/{bucket}/{object_path}"
