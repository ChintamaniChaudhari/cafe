"""Admin schemas — models for admin endpoints."""

import uuid
from pydantic import BaseModel, Field

class MenuItemCreate(BaseModel):
    category_id: uuid.UUID
    name: str = Field(max_length=128)
    description: str | None = None
    base_price: float = Field(gt=0)
    image_url: str | None = None
    modifiers: list[dict] | None = None
    is_veg: bool = True

class MenuItemUpdate(BaseModel):
    name: str | None = Field(None, max_length=128)
    description: str | None = None
    base_price: float | None = Field(None, gt=0)
    is_available: bool | None = None
    is_deleted: bool | None = None
    image_url: str | None = None
    modifiers: list[dict] | None = None
    is_veg: bool | None = None

class CategoryCreate(BaseModel):
    name: str = Field(max_length=64)
    sort_order: int = 0

class CategoryUpdate(BaseModel):
    name: str | None = Field(None, max_length=64)
    sort_order: int | None = None

class TenantUpdate(BaseModel):
    """Update tenant business info."""
    name: str | None = Field(None, max_length=128)
    currency_symbol: str | None = Field(None, max_length=8)
    theme_id: str | None = Field(None, max_length=64)
    gstin: str | None = Field(None, max_length=20)
    address: str | None = None
    phone: str | None = Field(None, max_length=20)

class TableCreate(BaseModel):
    label: str = Field(max_length=16)

class StaffCreate(BaseModel):
    username: str = Field(max_length=64)
    password: str = Field(min_length=6)
    role: str = Field(description="ADMIN or KITCHEN")

    def model_post_init(self, __context) -> None:
        if self.username:
            self.username = self.username.strip().lower()
