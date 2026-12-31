"""End-to-end HTTP + WebSocket multiplayer integration test."""

from __future__ import annotations

import asyncio
import json
import socket
import threading
import time
import unittest

import requests
import uvicorn
import websockets

from server.main import app, manager


def _find_free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


class WsClient:
    """Async helper wrapping a single player's WebSocket connection."""

    def __init__(self, ws_url: str, player_id: str) -> None:
        self.ws_url = ws_url
        self.player_id = player_id
        self.ws = None
        self.state: dict | None = None
        self.chats: list[dict] = []
        self.errors: list[str] = []
        self.voice_signals: list[dict] = []

    async def connect(self) -> None:
        self.ws = await websockets.connect(self.ws_url)
        await self.wait_for_state(lambda s: True)

    async def close(self) -> None:
        if self.ws:
            await self.ws.close()

    async def send(self, payload: dict) -> None:
        assert self.ws is not None
        await self.ws.send(json.dumps(payload))

    async def pump_once(self, timeout: float = 2.0) -> None:
        assert self.ws is not None
        raw = await asyncio.wait_for(self.ws.recv(), timeout=timeout)
        data = json.loads(raw)
        if data.get("type") == "state":
            self.state = data["state"]
        elif data.get("type") == "chat":
            self.chats.append(data["message"])
        elif data.get("type") == "error":
            self.errors.append(data.get("error", ""))
        elif data.get("type") == "voice_signal":
            self.voice_signals.append(data)

    async def wait_for_state(self, predicate, timeout: float = 3.0) -> dict:
        deadline = time.monotonic() + timeout
        while True:
            if self.state is not None and predicate(self.state):
                return self.state
            remaining = deadline - time.monotonic()
            if remaining <= 0:
                raise TimeoutError(f"Timed out waiting for state. Last state: {self.state}")
            await self.pump_once(timeout=remaining)


class LiveWebSocketIntegrationTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.port = _find_free_port()
        cls.base_http = f"http://127.0.0.1:{cls.port}"
        cls.base_ws = f"ws://127.0.0.1:{cls.port}"
        config = uvicorn.Config(app, host="127.0.0.1", port=cls.port, log_level="warning")
        cls.server = uvicorn.Server(config)
        cls.thread = threading.Thread(target=cls.server.run, daemon=True)
        cls.thread.start()

        deadline = time.monotonic() + 5.0
        while time.monotonic() < deadline:
            try:
                r = requests.get(f"{cls.base_http}/health", timeout=0.5)
                if r.status_code == 200:
                    break
            except Exception:
                time.sleep(0.1)

    @classmethod
    def tearDownClass(cls) -> None:
        cls.server.should_exit = True
        cls.thread.join(timeout=3.0)

    def test_static_branding_and_sound_assets_served(self) -> None:
        html = requests.get(f"{self.base_http}/", timeout=2).text
        self.assertIn("마피아24", html)
        self.assertIn("ver.2.0.0", html)
        self.assertIn("패치노트", html)
        self.assertIn("<h3>기록</h3>", html)
        self.assertNotIn("능력 메모장", html)
        self.assertIn("스킵", html)
        self.assertIn("BGM ON", html)
        self.assertIn("최후의 반론", html)
        self.assertIn("10초", html)
        self.assertIn("찬반 투표", html)
        self.assertIn("sound-volume-slider", html)
        self.assertIn("bgm-volume-slider", html)
        self.assertIn("직업 설명서", html)
        self.assertIn("room-patch-notes-btn", html)
        self.assertIn("phase-transition-overlay", html)
        self.assertIn("도둑 능력", html)
        self.assertIn("spectator-minigame-bar", html)
        self.assertIn("open-jump-minigame-btn", html)
        self.assertIn("open-reaction-minigame-btn", html)
        self.assertIn("jump-minigame-modal", html)
        self.assertIn("reaction-minigame-modal", html)
        self.assertIn("반응속도 테스트", html)
        self.assertIn("조작법", html)
        self.assertIn("다른 플레이어의 최고 기록", html)
        self.assertIn("decor-mafia-silhouette", html)
        self.assertIn("reveal-card-flipper", html)
        self.assertIn("mg-launcher-jump-top", html)
        self.assertIn("mg-launcher-rt-top", html)
        self.assertIn("lobby-minigame-champions", html)
        self.assertIn("gameover-minigame-champions", html)
        self.assertIn("toggle-mic-btn", html)
        self.assertIn("voice-status-pill", html)
        self.assertIn("마이크 OFF", html)
        self.assertNotIn("나만 보임", html)

        app_js = requests.get(f"{self.base_http}/static/app.js", timeout=2).text
        self.assertIn("탈락 플레이어 미니게임 추가", app_js)
        self.assertIn("추방 기능 추가", app_js)
        self.assertIn("음성 채팅 추가", app_js)
        self.assertIn("상황별 효과음 추가", app_js)
        self.assertIn("의사 BGM 변경", app_js)
        self.assertIn("update_voice_status", app_js)
        self.assertIn("voice_signal", app_js)
        self.assertIn("kick_player", app_js)
        self.assertIn("ROLE_SVG_PATHS", app_js)
        self.assertIn("eliminated-stamp", app_js)
        self.assertIn("tally-bar-fill", app_js)
        self.assertIn("is-new-msg", app_js)
        self.assertIn("role_reveal_bgm.mp3", app_js)
        self.assertIn("playEventSfx", app_js)
        self.assertIn("defense_tick", app_js)
        self.assertIn("vote_eliminated", app_js)
        self.assertIn("doctor_save", app_js)
        self.assertIn("soldier_shield", app_js)

        for sound_name in (
            "defeat.mp3",
            "victory.mp3",
            "mafia_ready.mp3",
            "click.mp3",
            "lobby_day_bgm.mp3",
            "thief_bgm.mp3",
            "detective_bgm.mp3",
            "soldier_bgm.mp3",
            "mafia_bgm.mp3",
            "police_bgm.mp3",
            "doctor_bgm.mp3",
            "citizen_bgm.mp3",
            "role_reveal_bgm.mp3",
        ):
            resp = requests.get(f"{self.base_http}/static/sounds/{sound_name}", timeout=2)
            self.assertEqual(resp.status_code, 200)
            self.assertGreater(len(resp.content), 1000)

    def test_eliminated_player_minigame_high_score_broadcast_ws(self) -> None:
        asyncio.run(self._run_minigame_ws_scenario())

    async def _run_minigame_ws_scenario(self) -> None:
        r1 = requests.post(f"{self.base_http}/api/rooms", json={"nickname": "민지"}, timeout=2).json()
        code = r1["code"]
        joins = [
            requests.post(
                f"{self.base_http}/api/rooms/join",
                json={"code": code, "nickname": name},
                timeout=2,
            ).json()
            for name in ("준호", "서연", "현우", "지민")
        ]
        all_auth = [r1, *joins]
        clients = [
            WsClient(f"{self.base_ws}/ws?code={code}&token={r['token']}", r["playerId"])
            for r in all_auth
        ]
        for c in clients:
            await c.connect()

        try:
            for c in clients:
                await c.wait_for_state(lambda s: len(s["players"]) == 5)
            await clients[0].send({
                "action": "update_role_config",
                "roleConfig": {"mafia": 1, "doctor": 1, "police": 1, "citizen": 2},
            })
            await clients[0].wait_for_state(lambda s: s["roleValidation"]["valid"] is True)
            await clients[0].send({"action": "start_game"})
            for c in clients:
                await c.wait_for_state(lambda s: s["phase"] == "ROLE_REVEAL")
                await c.send({"action": "confirm_role"})
            for c in clients:
                await c.wait_for_state(lambda s: s["phase"] == "DAY_DISCUSSION" and s["day"] == 1)
                await c.send({"action": "toggle_day_ready"})
            for c in clients:
                await c.wait_for_state(lambda s: s["phase"] == "NIGHT" and s["day"] == 1)

            by_role = {c.state["me"]["role"]: c for c in clients}
            citizens = [c for c in clients if c.state["me"]["role"] == "citizen"]
            victim_c = citizens[0]
            survivor_c = citizens[1]

            await by_role["mafia"].send({"action": "select_night_target", "targetId": victim_c.player_id})
            await by_role["mafia"].send({"action": "toggle_night_ready"})
            await by_role["doctor"].send({"action": "select_night_target", "targetId": survivor_c.player_id})
            await by_role["doctor"].send({"action": "toggle_night_ready"})
            await by_role["police"].send({"action": "select_night_target", "targetId": survivor_c.player_id})
            await by_role["police"].send({"action": "investigate_police"})
            await by_role["police"].send({"action": "toggle_night_ready"})

            for c in clients:
                await c.wait_for_state(lambda s: s["phase"] == "DAY_DISCUSSION" and s["day"] == 2)

            # Alive player cannot record minigame scores
            await survivor_c.send({"action": "submit_minigame_score", "score": 200})
            await asyncio.sleep(0.12)
            await survivor_c.pump_once()
            self.assertTrue(any("탈락한 플레이어만" in err for err in survivor_c.errors))

            # Eliminated player submits score -> all clients see leaderboard score updated
            await victim_c.send({"action": "submit_minigame_score", "score": 345})
            for c in clients:
                st = await c.wait_for_state(
                    lambda s: next(p for p in s["players"] if p["id"] == victim_c.player_id)["minigameBestScore"] == 345
                )
                self.assertEqual(
                    next(p for p in st["players"] if p["id"] == victim_c.player_id)["minigameBestScore"],
                    345,
                )

            # Alive player cannot submit reaction score; dead player fastest ms broadcasts cleanly
            await survivor_c.send({"action": "submit_reaction_score", "ms": 175})
            await asyncio.sleep(0.12)
            await survivor_c.pump_once()
            self.assertTrue(any("탈락한 플레이어만" in err for err in survivor_c.errors))

            await victim_c.send({"action": "submit_reaction_score", "ms": 215})
            for c in clients:
                await c.wait_for_state(
                    lambda s: next(p for p in s["players"] if p["id"] == victim_c.player_id)["reactionBestMs"] == 215
                )

            # Faster ms replaces 215 -> 178 across all clients
            await victim_c.send({"action": "submit_reaction_score", "ms": 178})
            for c in clients:
                await c.wait_for_state(
                    lambda s: next(p for p in s["players"] if p["id"] == victim_c.player_id)["reactionBestMs"] == 178
                )
        finally:
            for c in clients:
                await c.close()

    def test_host_kick_player_ws(self) -> None:
        asyncio.run(self._run_kick_ws_scenario())

    async def _run_kick_ws_scenario(self) -> None:
        r1 = requests.post(f"{self.base_http}/api/rooms", json={"nickname": "민지"}, timeout=2).json()
        code = r1["code"]
        r2 = requests.post(f"{self.base_http}/api/rooms/join", json={"code": code, "nickname": "준호"}, timeout=2).json()
        r3 = requests.post(f"{self.base_http}/api/rooms/join", json={"code": code, "nickname": "서연"}, timeout=2).json()

        c1 = WsClient(f"{self.base_ws}/ws?code={code}&token={r1['token']}", r1["playerId"])
        c2 = WsClient(f"{self.base_ws}/ws?code={code}&token={r2['token']}", r2["playerId"])
        c3 = WsClient(f"{self.base_ws}/ws?code={code}&token={r3['token']}", r3["playerId"])
        for c in (c1, c2, c3):
            await c.connect()

        try:
            for c in (c1, c2, c3):
                await c.wait_for_state(lambda s: len(s["players"]) == 3)

            # Non-host cannot kick
            await c2.send({"action": "kick_player", "targetId": c3.player_id})
            deadline = time.monotonic() + 2.0
            while not any("방장만" in err for err in c2.errors) and time.monotonic() < deadline:
                await c2.pump_once(timeout=max(0.1, deadline - time.monotonic()))
            self.assertTrue(any("방장만" in err for err in c2.errors))

            # Host kicks c2 -> c2 receives fatal kick error; c1 & c3 see player removed
            await c1.send({"action": "kick_player", "targetId": c2.player_id})
            for c in (c1, c3):
                st = await c.wait_for_state(lambda s: len(s["players"]) == 2)
                self.assertNotIn(c2.player_id, [p["id"] for p in st["players"]])

            deadline = time.monotonic() + 2.0
            kick_msg = None
            while time.monotonic() < deadline:
                raw = await asyncio.wait_for(c2.ws.recv(), timeout=max(0.1, deadline - time.monotonic()))
                msg = json.loads(raw)
                if msg.get("type") == "error":
                    kick_msg = msg
                    break
            self.assertIsNotNone(kick_msg)
            self.assertTrue(kick_msg.get("fatal"))
            self.assertIn("추방", kick_msg.get("error", ""))
        finally:
            for c in (c1, c2, c3):
                try:
                    await c.close()
                except Exception:
                    pass

    def test_voice_status_and_signaling_relay_ws(self) -> None:
        asyncio.run(self._run_voice_ws_scenario())

    async def _run_voice_ws_scenario(self) -> None:
        r1 = requests.post(f"{self.base_http}/api/rooms", json={"nickname": "보이스1"}, timeout=2).json()
        code = r1["code"]
        r2 = requests.post(f"{self.base_http}/api/rooms/join", json={"code": code, "nickname": "보이스2"}, timeout=2).json()
        r3 = requests.post(f"{self.base_http}/api/rooms/join", json={"code": code, "nickname": "보이스3"}, timeout=2).json()

        c1 = WsClient(f"{self.base_ws}/ws?code={code}&token={r1['token']}", r1["playerId"])
        c2 = WsClient(f"{self.base_ws}/ws?code={code}&token={r2['token']}", r2["playerId"])
        c3 = WsClient(f"{self.base_ws}/ws?code={code}&token={r3['token']}", r3["playerId"])
        try:
            await c1.connect()
            await c2.connect()
            await c3.connect()

            # Mic toggle broadcasts micOn state to all peers
            await c1.send({"action": "update_voice_status", "micOn": True})
            for c in (c1, c2, c3):
                st = await c.wait_for_state(
                    lambda s: any(p["id"] == c1.player_id and p.get("micOn") is True for p in s["players"])
                )
                self.assertEqual(len(st["voice"]["deliverToIds"]), 2)

            # Signaling relay delivers exclusively to targetId with fromId attached
            offer_sig = {"description": {"type": "offer", "sdp": "v=0-fake-sdp"}}
            await c1.send({"action": "voice_signal", "targetId": c2.player_id, "signal": offer_sig})

            deadline = time.monotonic() + 2.0
            while not c2.voice_signals and time.monotonic() < deadline:
                await c2.pump_once(timeout=max(0.1, deadline - time.monotonic()))
            self.assertEqual(len(c2.voice_signals), 1)
            self.assertEqual(c2.voice_signals[0]["fromId"], c1.player_id)
            self.assertEqual(c2.voice_signals[0]["signal"], offer_sig)

            # Ensure c3 did NOT receive c1->c2 signal (pump briefly if anything queued)
            try:
                await c3.pump_once(timeout=0.15)
            except asyncio.TimeoutError:
                pass
            self.assertEqual(c3.voice_signals, [])
        finally:
            for c in (c1, c2, c3):
                try:
                    await c.close()
                except Exception:
                    pass

    def test_end_to_end_four_player_game_over_ws(self) -> None:
        asyncio.run(self._run_scenario())

    async def _run_scenario(self) -> None:
        # 1. Create room & join 3 more players (4 total)
        r1 = requests.post(f"{self.base_http}/api/rooms", json={"nickname": "민지"}, timeout=2).json()
        code = r1["code"]
        self.assertRegex(code, r"^\d{4}$")

        r2 = requests.post(f"{self.base_http}/api/rooms/join", json={"code": code, "nickname": "준호"}, timeout=2).json()
        r3 = requests.post(f"{self.base_http}/api/rooms/join", json={"code": code, "nickname": "서연"}, timeout=2).json()
        r4 = requests.post(f"{self.base_http}/api/rooms/join", json={"code": code, "nickname": "현우"}, timeout=2).json()

        clients = [
            WsClient(f"{self.base_ws}/ws?code={code}&token={r['token']}", r["playerId"])
            for r in (r1, r2, r3, r4)
        ]
        for c in clients:
            await c.connect()

        try:
            for c in clients:
                await c.wait_for_state(lambda s: len(s["players"]) == 4)

            # 2. Private notes in lobby + role config
            await clients[0].send({"action": "update_note", "note": "방장 메모"})
            await clients[1].send({"action": "update_note", "note": "준호 메모"})
            await clients[0].wait_for_state(lambda s: s["me"]["note"] == "방장 메모")
            await clients[1].wait_for_state(lambda s: s["me"]["note"] == "준호 메모")

            # Ensure client 1 cannot see client 0's note in LOBBY
            c1_lobby = await clients[1].wait_for_state(lambda s: len(s["players"]) == 4)
            c0_seen_by_c1 = next(p for p in c1_lobby["players"] if p["id"] == clients[0].player_id)
            self.assertEqual(c0_seen_by_c1["note"], "")

            await clients[0].send({
                "action": "update_role_config",
                "roleConfig": {"mafia": 1, "doctor": 1, "police": 1, "citizen": 1},
            })
            await clients[0].wait_for_state(lambda s: s["roleValidation"]["valid"] is True)

            # 3. Start game -> ROLE_REVEAL (notes now revealed, auto-advances after role_reveal_duration_seconds!)
            manager.rooms[code].role_reveal_duration_seconds = 0.25
            await clients[0].send({"action": "start_game"})
            for c in clients:
                st = await c.wait_for_state(lambda s: s["phase"] == "ROLE_REVEAL")
                c0_view = next(p for p in st["players"] if p["id"] == clients[0].player_id)
                self.assertEqual(c0_view["note"], "방장 메모")

            # Do NOT click confirm_role; timer auto-transitions all clients to DAY_DISCUSSION
            for c in clients:
                await c.wait_for_state(lambda s: s["phase"] == "DAY_DISCUSSION" and s["day"] == 1, timeout=3.0)

            # 4. Day 1 -> all ready -> Night 1
            for c in clients:
                await c.send({"action": "toggle_day_ready"})
            for c in clients:
                await c.wait_for_state(lambda s: s["phase"] == "NIGHT" and s["day"] == 1)

            by_role = {c.state["me"]["role"]: c for c in clients}
            mafia_c = by_role["mafia"]
            doctor_c = by_role["doctor"]
            police_c = by_role["police"]
            citizen_c = by_role["citizen"]

            # Secret night chat restricted: citizen gets error; mafia succeeds without doctor seeing it
            await citizen_c.send({"action": "send_chat", "channel": "night", "text": "시민 비밀 대화"})
            await asyncio.sleep(0.15)
            await citizen_c.pump_once()
            self.assertTrue(any("비밀 채팅" in err for err in citizen_c.errors))

            await mafia_c.send({"action": "send_chat", "channel": "night", "text": "마피아 비밀 대화"})
            await asyncio.sleep(0.15)
            await mafia_c.pump_once()
            self.assertTrue(any(m["text"] == "마피아 비밀 대화" for m in mafia_c.chats))
            self.assertFalse(any(m["text"] == "마피아 비밀 대화" for m in doctor_c.chats))

            # 5, 6, 7. Mafia targets citizen, Doctor ALSO saves citizen, Police investigates Mafia
            await mafia_c.send({"action": "select_night_target", "targetId": citizen_c.player_id})
            await mafia_c.wait_for_state(lambda s: s["nightState"]["targetId"] == citizen_c.player_id)
            await mafia_c.send({"action": "toggle_night_ready"})

            await doctor_c.send({"action": "select_night_target", "targetId": citizen_c.player_id})
            await doctor_c.wait_for_state(lambda s: s["nightState"]["targetId"] == citizen_c.player_id)
            await doctor_c.send({"action": "toggle_night_ready"})

            await police_c.send({"action": "select_night_target", "targetId": mafia_c.player_id})
            await police_c.wait_for_state(lambda s: s["nightState"]["targetId"] == mafia_c.player_id)
            await police_c.send({"action": "investigate_police"})
            pol_res = await police_c.wait_for_state(lambda s: s["nightState"]["investigated"] is True)
            self.assertEqual(pol_res["nightState"]["result"]["status"], "success")
            await police_c.send({"action": "toggle_night_ready"})

            # 8. Day 2 starts with Doctor save message
            for c in clients:
                st = await c.wait_for_state(lambda s: s["phase"] == "DAY_DISCUSSION" and s["day"] == 2)
                self.assertEqual(st["lastNightSummary"]["message"], "마피아의 공격이 있었지만 의사가 살려냈습니다.")

            # 9. Day 2 skip -> VOTE_RESULT auto-advances to NIGHT -> Day 3 votes Mafia -> Final Defense -> Approval Vote -> Citizen win!
            manager.rooms[code].vote_result_duration_seconds = 0.25
            for c in clients:
                await c.send({"action": "toggle_day_ready"})
            for c in clients:
                await c.wait_for_state(lambda s: s["phase"] == "DAY_VOTE" and s["day"] == 2)
            for c in clients:
                await c.send({"action": "submit_vote", "skip": True})
            for c in clients:
                st = await c.wait_for_state(lambda s: s["phase"] == "VOTE_RESULT")
                self.assertGreater(st["voteResultRemainingMs"], 0)
            # Without clicking confirm_vote_result, timer auto-advances to Night 2
            for c in clients:
                await c.wait_for_state(lambda s: s["phase"] == "NIGHT" and s["day"] == 2, timeout=3.0)
            await mafia_c.send({"action": "select_night_target", "targetId": citizen_c.player_id})
            await mafia_c.send({"action": "toggle_night_ready"})
            await doctor_c.send({"action": "select_night_target", "targetId": citizen_c.player_id})
            await doctor_c.send({"action": "toggle_night_ready"})
            await police_c.send({"action": "select_night_target", "targetId": citizen_c.player_id})
            await police_c.send({"action": "investigate_police"})
            await police_c.send({"action": "toggle_night_ready"})
            for c in clients:
                await c.wait_for_state(lambda s: s["phase"] == "DAY_DISCUSSION" and s["day"] == 3)

            # Day 3: Vote Mafia -> 10s Final Defense (shortened for test) -> Approval Vote -> Citizen win!
            manager.rooms[code].defense_duration_seconds = 0.25
            for c in clients:
                await c.send({"action": "toggle_day_ready"})
            for c in clients:
                await c.wait_for_state(lambda s: s["phase"] == "DAY_VOTE" and s["day"] == 3)

            for c in clients:
                await c.send({"action": "submit_vote", "targetId": mafia_c.player_id})

            for c in clients:
                await c.wait_for_state(lambda s: s["phase"] == "FINAL_DEFENSE")

            # Wait for defense timer to auto-advance to APPROVAL_VOTE
            for c in clients:
                await c.wait_for_state(lambda s: s["phase"] == "APPROVAL_VOTE", timeout=3.0)

            for c in (doctor_c, police_c, citizen_c):
                await c.send({"action": "submit_approval_vote", "choice": "approve"})

            for c in clients:
                st = await c.wait_for_state(lambda s: s["phase"] == "GAME_OVER")
                self.assertEqual(st["winMessage"], "시민의 승리")

            # 12. Host returns everyone to lobby
            await clients[0].send({"action": "return_to_lobby"})
            for c in clients:
                st = await c.wait_for_state(lambda s: s["phase"] == "LOBBY")
                self.assertIsNone(st["me"]["role"])
        finally:
            for c in clients:
                await c.close()


if __name__ == "__main__":
    unittest.main()
