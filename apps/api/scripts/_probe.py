"""Scratch: look at the installed framework versions. Deleted before hand-back."""

from __future__ import annotations

import inspect
from collections.abc import Iterator
from typing import Annotated, Any

import fastapi.routing
from fastapi import APIRouter, FastAPI, Request
from fastapi.responses import JSONResponse
from fastapi.testclient import TestClient
from pydantic import BaseModel, ConfigDict, StringConstraints
from starlette.exceptions import HTTPException as StarletteHTTPException
from starlette.middleware.cors import CORSMiddleware

Name = Annotated[str, StringConstraints(pattern=r"^[A-Za-z0-9.:_-]{1,8}$")]


class Body(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True, allow_inf_nan=False)
    name: Name = "a"
    params: dict[Name, int | float | Name | bool | None] = {}


print("APIRouter params:", [p for p in inspect.signature(APIRouter.__init__).parameters if "body" in p or "limit" in p])
print("add_api_route params:", [p for p in inspect.signature(APIRouter.add_api_route).parameters if "body" in p])
src = inspect.getsource(fastapi.routing)
i = src.find("def validate_max_body_size")
print(src[i : i + 600])
i = src.find("Content Too Large")
print("...", src[max(0, i - 1500) : i + 300])

app = FastAPI(docs_url=None, redoc_url=None)
router = APIRouter(max_body_size=200)


@router.post("/batch")
def batch(body: Body) -> dict[str, Any]:
    return body.model_dump()


app.include_router(router)
app.add_middleware(CORSMiddleware, allow_origins=["http://localhost:5173"])


@app.exception_handler(StarletteHTTPException)
def http_error(request: Request, exc: StarletteHTTPException) -> JSONResponse:
    return JSONResponse({"error": {"code": f"http-{exc.status_code}", "message": str(exc.detail)}}, exc.status_code)


@app.exception_handler(Exception)
def crash(request: Request, exc: Exception) -> JSONResponse:
    return JSONResponse({"error": {"code": "internal"}}, 500)


@app.get("/boom")
def boom() -> dict[str, Any]:
    raise RuntimeError("secret detail")


def chunks() -> Iterator[bytes]:
    yield b'{"name": "a"'
    yield b" " * 400
    yield b"}"


J = {"content-type": "application/json", "Origin": "http://localhost:5173"}
c = TestClient(app, raise_server_exceptions=False)
for label, r in [
    ("ok", c.post("/batch", json={"name": "ab", "params": {"x": 1, "y": "z"}}, headers=J)),
    ("too big (length)", c.post("/batch", content=b'{"name": "a"' + b" " * 400 + b"}", headers=J)),
    ("too big (chunked)", c.post("/batch", content=chunks(), headers=J)),
    ("lone surrogate", c.post("/batch", content=b'{"name": "\\ud800"}', headers=J)),
    ("newline end", c.post("/batch", content=b'{"name": "ab\\n"}', headers=J)),
    ("non ascii digit", c.post("/batch", content='{"name": "a٣"}'.encode(), headers=J)),
    ("bad key", c.post("/batch", json={"params": {"e mail": 1}}, headers=J)),
    ("bad value", c.post("/batch", json={"params": {"x": "a@b.c"}}, headers=J)),
    ("500", c.get("/boom", headers=J)),
]:
    heads = {k: v for k, v in r.headers.items() if k.startswith(("access-control", "cache", "vary"))}
    print(f"{label:22} {r.status_code} {r.text[:300]} {heads}")
