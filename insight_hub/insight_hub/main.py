from fastapi import FastAPI

from .api import router
from .config import get_settings
from .db import init_db

settings = get_settings()
app = FastAPI(title=settings.app_name, version="0.1.0")


@app.on_event("startup")
def startup() -> None:
    init_db()


app.include_router(router, prefix=settings.api_prefix)
