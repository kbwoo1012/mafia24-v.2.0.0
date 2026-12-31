"""Room lifecycle, reconnection, and WebSocket broadcast management."""

from __future__ import annotations

import asyncio
import datetime as dt
import random
import re
import uuid
from typing import Any

from starlette.websockets import WebSocket

from .game_engine import (
    GameError,
    add_chat_message,
    advance_defense_to_approval,
    advance_role_reveal_to_day,
    advance_vote_result_to_night,
    build_client_state,
    confirm_vote_result,
    eliminate_disconnected_player,
    get_player,
    investigate_police,
    kick_player,
    recommend_role_config,
    return_to_lobby,
    sanitize_nickname,
    sanitize_note,
    select_night_target,
    select_thief_target,
    start_game,
    submit_approval_vote,
    submit_minigame_score,
    submit_reaction_score,
    submit_vote,
    toggle_day_ready,
    toggle_night_ready,
    toggle_role_reveal_ready,
    update_player_note,
    update_role_config,
    update_voice_status,
)
from .models import SKIP_VOTE_ID, Player, Room

CODE_PATTERN = re.compile(r"^\d{4}$")
LOBBY_DISCONNECT_GRACE_SECONDS = 8.0


class RoomManager:
    """In-memory room registry and WebSocket session coordinator."""

    def __init__(self) -> None:
        self.rooms: dict[str, Room] = {}
        self.connections: dict[tuple[str, str], WebSocket] = {}
        self._grace_tasks: dict[tuple[str, str], asyncio.Task[Any]] = {}
        self._defense_tasks: dict[str, asyncio.Task[Any]] = {}
        self._role_reveal_tasks: dict[str, asyncio.Task[Any]] = {}
        self._vote_result_tasks: dict[str, asyncio.Task[Any]] = {}

    def _cancel_vote_result_timer(self, code: str) -> None:
        task = self._vote_result_tasks.pop(code, None)
        if task and not task.done():
            task.cancel()

    def _sync_vote_result_timer(self, room: Room) -> None:
        if room.phase == "VOTE_RESULT":
            existing = self._vote_result_tasks.get(room.code)
            if not existing or existing.done():
                self._vote_result_tasks[room.code] = asyncio.create_task(
                    self._run_vote_result_timer(room.code, room.vote_result_duration_seconds)
                )
        else:
            self._cancel_vote_result_timer(room.code)

    async def _run_vote_result_timer(self, code: str, duration: float) -> None:
        try:
            await asyncio.sleep(max(0.05, duration))
        except asyncio.CancelledError:
            return
        self._vote_result_tasks.pop(code, None)
        room = self.rooms.get(code)
        if not room or room.phase != "VOTE_RESULT":
            return
        advance_vote_result_to_night(room)
        await self.broadcast_state(room)

    def _cancel_defense_timer(self, code: str) -> None:
        task = self._defense_tasks.pop(code, None)
        if task and not task.done():
            task.cancel()

    def _cancel_role_reveal_timer(self, code: str) -> None:
        task = self._role_reveal_tasks.pop(code, None)
        if task and not task.done():
            task.cancel()

    def _sync_role_reveal_timer(self, room: Room) -> None:
        if room.phase == "ROLE_REVEAL":
            existing = self._role_reveal_tasks.get(room.code)
            if not existing or existing.done():
                self._role_reveal_tasks[room.code] = asyncio.create_task(
                    self._run_role_reveal_timer(room.code, room.role_reveal_duration_seconds)
                )
        else:
            self._cancel_role_reveal_timer(room.code)

    async def _run_role_reveal_timer(self, code: str, duration: float) -> None:
        try:
            await asyncio.sleep(max(0.05, duration))
        except asyncio.CancelledError:
            return
        self._role_reveal_tasks.pop(code, None)
        room = self.rooms.get(code)
        if not room or room.phase != "ROLE_REVEAL":
            return
        advance_role_reveal_to_day(room)
        await self.broadcast_state(room)

    def _sync_defense_timer(self, room: Room) -> None:
        if room.phase == "FINAL_DEFENSE":
            existing = self._defense_tasks.get(room.code)
            if not existing or existing.done():
                self._defense_tasks[room.code] = asyncio.create_task(
                    self._run_defense_timer(room.code, room.defense_duration_seconds)
                )
        else:
            self._cancel_defense_timer(room.code)

    async def _run_defense_timer(self, code: str, duration: float) -> None:
        try:
            await asyncio.sleep(max(0.05, duration))
        except asyncio.CancelledError:
            return
        self._defense_tasks.pop(code, None)
        room = self.rooms.get(code)
        if not room or room.phase != "FINAL_DEFENSE":
            return
        advance_defense_to_approval(room)
        await self.broadcast_state(room)

    def _generate_code(self) -> str:
        if len(self.rooms) >= 9000:
            raise GameError("현재 생성 가능한 방이 가득 찼습니다. 잠시 후 다시 시도해 주세요.")
        for _ in range(100):
            code = f"{random.randint(1000, 9999)}"
            if code not in self.rooms:
                return code
        for num in range(1000, 10000):
            code = str(num)
            if code not in self.rooms:
                return code
        raise GameError("초대 코드를 생성할 수 없습니다.")

    def create_room(self, raw_nickname: str, raw_note: str = "") -> tuple[Room, Player]:
        nickname = sanitize_nickname(raw_nickname)
        note = sanitize_note(raw_note)
        code = self._generate_code()
        player = Player(
            id=str(uuid.uuid4()),
            token=str(uuid.uuid4()),
            nickname=nickname,
            note=note,
        )
        room = Room(
            code=code,
            host_id=player.id,
            role_config=recommend_role_config(4),
            players=[player],
        )
        self.rooms[code] = room
        return room, player

    def join_room(self, raw_code: str, raw_nickname: str, raw_note: str = "") -> tuple[Room, Player]:
        code = (raw_code or "").strip()
        if not CODE_PATTERN.fullmatch(code):
            raise GameError("초대 코드는 숫자 4자리로 입력해 주세요.")
        nickname = sanitize_nickname(raw_nickname)
        note = sanitize_note(raw_note)

        room = self.rooms.get(code)
        if not room:
            raise GameError("존재하지 않는 초대 코드입니다.")
        if room.phase != "LOBBY":
            raise GameError("이미 게임이 시작된 방에는 입장할 수 없습니다.")
        if any(p.nickname.lower() == nickname.lower() for p in room.players):
            raise GameError("같은 방에 이미 사용 중인 닉네임입니다.")

        player = Player(
            id=str(uuid.uuid4()),
            token=str(uuid.uuid4()),
            nickname=nickname,
            note=note,
        )
        room.players.append(player)
        return room, player

    def authenticate_player(self, code: str, token: str) -> tuple[Room, Player]:
        room = self.rooms.get((code or "").strip())
        if not room:
            raise GameError("존재하지 않는 방입니다.")
        for player in room.players:
            if player.token == token:
                return room, player
        raise GameError("세션이 만료되었거나 방에 속해 있지 않습니다.")

    def register_socket(self, code: str, player_id: str, ws: WebSocket) -> None:
        key = (code, player_id)
        pending = self._grace_tasks.pop(key, None)
        if pending and not pending.done():
            pending.cancel()

        self.connections[key] = ws
        room = self.rooms.get(code)
        if room:
            for p in room.players:
                if p.id == player_id:
                    p.connected = True
                    break

    async def handle_disconnect(self, code: str, player_id: str, ws: WebSocket) -> None:
        key = (code, player_id)
        if self.connections.get(key) is not ws:
            return
        self.connections.pop(key, None)

        room = self.rooms.get(code)
        if not room:
            return

        try:
            player = get_player(room, player_id)
        except GameError:
            return

        player.connected = False
        player.mic_on = False
        await self.broadcast_state(room)

        # In LOBBY, remove disconnected players after a grace period so refreshes work smoothly
        # while closed tabs don't leave ghost players behind.
        if room.phase == "LOBBY":
            task = asyncio.create_task(self._lobby_disconnect_cleanup(code, player_id))
            self._grace_tasks[key] = task

    async def _lobby_disconnect_cleanup(self, code: str, player_id: str) -> None:
        try:
            await asyncio.sleep(LOBBY_DISCONNECT_GRACE_SECONDS)
        except asyncio.CancelledError:
            return

        key = (code, player_id)
        self._grace_tasks.pop(key, None)
        if key in self.connections:
            return

        room = self.rooms.get(code)
        if not room or room.phase != "LOBBY":
            return

        player = next((p for p in room.players if p.id == player_id), None)
        if player and not player.connected:
            await self.leave_room(code, player_id)

    async def leave_room(self, code: str, player_id: str) -> None:
        key = (code, player_id)
        pending = self._grace_tasks.pop(key, None)
        if pending and not pending.done():
            pending.cancel()
        self.connections.pop(key, None)

        room = self.rooms.get(code)
        if not room:
            return

        if room.phase in ("LOBBY", "GAME_OVER"):
            room.players = [p for p in room.players if p.id != player_id]
            if not room.players:
                self._cancel_defense_timer(code)
                self._cancel_role_reveal_timer(code)
                self._cancel_vote_result_timer(code)
                self.rooms.pop(code, None)
                return
            if room.host_id == player_id:
                connected_next = next((p for p in room.players if p.connected), room.players[0])
                room.host_id = connected_next.id
            await self.broadcast_state(room)
            return

        # Mid-game explicit leave: mark disconnected and pass host if needed so remaining players aren't blocked.
        try:
            player = get_player(room, player_id)
        except GameError:
            return
        player.connected = False
        if room.host_id == player_id:
            connected_next = next((p for p in room.players if p.connected and p.id != player_id), None)
            if connected_next:
                room.host_id = connected_next.id
        if not any(p.connected for p in room.players):
            self._cancel_defense_timer(code)
            self._cancel_role_reveal_timer(code)
            self._cancel_vote_result_timer(code)
            self.rooms.pop(code, None)
            return
        await self.broadcast_state(room)

    async def dispatch_action(self, code: str, player_id: str, payload: dict[str, Any]) -> None:
        room = self.rooms.get(code)
        if not room:
            raise GameError("방이 존재하지 않습니다.")

        action = payload.get("action")
        if action == "update_note":
            update_player_note(room, player_id, str(payload.get("note", "")))
        elif action == "update_role_config":
            config = payload.get("roleConfig")
            if not isinstance(config, dict):
                raise GameError("잘못된 직업 설정 형식입니다.")
            update_role_config(room, player_id, config)
        elif action == "apply_recommended_roles":
            update_role_config(room, player_id, recommend_role_config(len(room.players)))
        elif action == "start_game":
            start_game(room, player_id)
        elif action == "confirm_role":
            toggle_role_reveal_ready(room, player_id)
        elif action == "toggle_day_ready":
            toggle_day_ready(room, player_id)
        elif action == "select_thief_target":
            select_thief_target(room, player_id, str(payload.get("targetId", "")))
        elif action == "submit_vote":
            target_id = SKIP_VOTE_ID if payload.get("skip") else str(payload.get("targetId", ""))
            submit_vote(room, player_id, target_id)
        elif action == "submit_approval_vote":
            submit_approval_vote(room, player_id, str(payload.get("choice", "")))
        elif action == "confirm_vote_result":
            confirm_vote_result(room, player_id)
        elif action == "select_night_target":
            select_night_target(room, player_id, str(payload.get("targetId", "")))
        elif action == "investigate_police":
            investigate_police(room, player_id)
        elif action == "toggle_night_ready":
            toggle_night_ready(room, player_id)
        elif action == "eliminate_disconnected":
            eliminate_disconnected_player(room, player_id, str(payload.get("targetId", "")))
        elif action == "kick_player":
            kicked = kick_player(room, player_id, str(payload.get("targetId", "")))
            key = (room.code, kicked.id)
            pending = self._grace_tasks.pop(key, None)
            if pending and not pending.done():
                pending.cancel()
            kicked_ws = self.connections.pop(key, None)
            if kicked_ws:
                try:
                    await kicked_ws.send_json(
                        {
                            "type": "error",
                            "error": "방장에 의해 방에서 추방되었습니다.",
                            "fatal": True,
                        }
                    )
                    await kicked_ws.close(code=4002)
                except Exception:
                    pass
        elif action == "return_to_lobby":
            return_to_lobby(room, player_id)
        elif action == "submit_minigame_score":
            updated = submit_minigame_score(room, player_id, payload.get("score"))
            if not updated:
                return
            await self.broadcast_state(room)
            return
        elif action == "submit_reaction_score":
            updated = submit_reaction_score(room, player_id, payload.get("ms"))
            if not updated:
                return
            await self.broadcast_state(room)
            return
        elif action == "update_voice_status":
            updated = update_voice_status(room, player_id, payload.get("micOn"))
            if not updated:
                return
            await self.broadcast_state(room)
            return
        elif action == "voice_signal":
            target_id = str(payload.get("targetId", ""))
            signal = payload.get("signal")
            if not isinstance(signal, dict):
                raise GameError("잘못된 음성 시그널 형식입니다.")
            target = get_player(room, target_id)
            if target.id == player_id:
                return
            target_ws = self.connections.get((room.code, target.id))
            if target_ws:
                try:
                    await target_ws.send_json(
                        {
                            "type": "voice_signal",
                            "fromId": player_id,
                            "signal": signal,
                        }
                    )
                except Exception:
                    pass
            return
        elif action == "send_chat":
            channel = str(payload.get("channel", "day"))
            text = str(payload.get("text", ""))
            now = dt.datetime.now().strftime("%H:%M")
            scope, msg = add_chat_message(room, player_id, text, channel, str(uuid.uuid4()), now)
            await self.broadcast_chat(room, scope, msg)
            return
        else:
            raise GameError("지원하지 않는 요청입니다.")

        self._sync_role_reveal_timer(room)
        self._sync_defense_timer(room)
        self._sync_vote_result_timer(room)
        await self.broadcast_state(room)

    async def broadcast_state(self, room: Room) -> None:
        for player in list(room.players):
            ws = self.connections.get((room.code, player.id))
            if not ws:
                continue
            state = build_client_state(room, player.id)
            try:
                await ws.send_json({"type": "state", "state": state})
            except Exception:
                pass

    async def broadcast_chat(self, room: Room, scope: str, msg: dict) -> None:
        for player in list(room.players):
            ws = self.connections.get((room.code, player.id))
            if not ws:
                continue
            allowed = False
            if scope == "all":
                allowed = True
            elif scope == "dead":
                allowed = not player.alive
            elif scope.startswith("role:"):
                target_role = scope.split(":", 1)[1]
                is_joined_thief = (
                    target_role == "mafia"
                    and room.phase == "NIGHT"
                    and player.thief_joined_mafia
                )
                allowed = player.alive and (player.role == target_role or is_joined_thief)

            if allowed:
                try:
                    await ws.send_json({"type": "chat", "message": msg})
                except Exception:
                    pass
