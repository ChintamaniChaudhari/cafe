from pydantic import BaseModel, ConfigDict
from typing import Optional

class SetupRequest(BaseModel):
    cafe_name: str
    currency: str
    admin_username: str
    admin_password: str

    model_config = ConfigDict(extra="forbid")
