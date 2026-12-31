"""Starlette HTTP & WebSocket entrypoint for the online Mafia game."""

from __future__ import annotations

from pathlib import Path
from typing import Any

from starlette.applications import Starlette
from starlette.requests import Request
from starlette.responses import FileResponse, JSONResponse
from starlette.routing import Mount, Route, WebSocketRoute
from starlette.staticfiles import StaticFiles
from starlette.websockets import WebSocket, WebSocketDisconnect

from .game_engine import GameError, build_client_state
from .room_manager import RoomManager

BASE_DIR = Path(__file__).resolve().parent.parent
STATIC_DIR = BASE_DIR / "static"

manager = RoomManager()


async def index(request: Request) -> FileResponse:
    return FileResponse(STATIC_DIR / "index.html")


async def health(request: Request) -> JSONResponse:
    return JSONResponse({"ok": True, "rooms": len(manager.rooms)})


async def api_create_room(request: Request) -> JSONResponse:
    try:
        body: dict[str, Any] = await request.json()
    except Exception:
        return JSONResponse({"error": "잘못된 요청입니다."}, status_code=400)

    try:
        room, player = manager.create_room(
            str(body.get("nickname", "")),
            str(body.get("note", "")),
        )
    except GameError as exc:
        return JSONResponse({"error": str(exc)}, status_code=400)

    return JSONResponse(
        {
            "code": room.code,
            "playerId": player.id,
            "token": player.token,
            "state": build_client_state(room, player.id),
        }
    )


async def api_join_room(request: Request) -> JSONResponse:
    try:
        body: dict[str, Any] = await request.json()
    except Exception:
        return JSONResponse({"error": "잘못된 요청입니다."}, status_code=400)

    try:
        room, player = manager.join_room(
            str(body.get("code", "")),
            str(body.get("nickname", "")),
            str(body.get("note", "")),
        )
    except GameError as exc:
        return JSONResponse({"error": str(exc)}, status_code=400)

    await manager.broadcast_state(room)
    return JSONResponse(
        {
            "code": room.code,
            "playerId": player.id,
            "token": player.token,
            "state": build_client_state(room, player.id),
        }
    )


async def api_leave_room(request: Request) -> JSONResponse:
    try:
        body: dict[str, Any] = await request.json()
    except Exception:
        return JSONResponse({"error": "잘못된 요청입니다."}, status_code=400)

    code = str(body.get("code", ""))
    token = str(body.get("token", ""))
    try:
        room, player = manager.authenticate_player(code, token)
    except GameError:
        return JSONResponse({"ok": True})

    await manager.leave_room(room.code, player.id)
    return JSONResponse({"ok": True})


async def websocket_endpoint(websocket: WebSocket) -> None:
    code = websocket.query_params.get("code", "")
    token = websocket.query_params.get("token", "")
    await websocket.accept()

    try:
        room, player = manager.authenticate_player(code, token)
    except GameError as exc:
        await websocket.send_json({"type": "error", "error": str(exc), "fatal": True})
        await websocket.close(code=4001)
        return

    manager.register_socket(room.code, player.id, websocket)
    await manager.broadcast_state(room)

    try:
        while True:
            payload = await websocket.receive_json()
            if not isinstance(payload, dict):
                await websocket.send_json({"type": "error", "error": "잘못된 메시지 형식입니다."})
                continue
            try:
                await manager.dispatch_action(room.code, player.id, payload)
            except GameError as exc:
                await websocket.send_json({"type": "error", "error": str(exc)})
    except WebSocketDisconnect:
        await manager.handle_disconnect(room.code, player.id, websocket)
    except Exception:
        await manager.handle_disconnect(room.code, player.id, websocket)


routes = [
    Route("/", index),
    Route("/health", health),
    Route("/api/rooms", api_create_room, methods=["POST"]),
    Route("/api/rooms/join", api_join_room, methods=["POST"]),
    Route("/api/rooms/leave", api_leave_room, methods=["POST"]),
    WebSocketRoute("/ws", websocket_endpoint),
    Mount("/static", StaticFiles(directory=STATIC_DIR), name="static"),
]

app = Starlette(routes=routes)
