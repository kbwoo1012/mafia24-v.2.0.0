"""Unit tests for all 12 Mafia game specifications and security projections."""

from __future__ import annotations

import random
import re
import unittest

from server.game_engine import (
    GameError,
    add_chat_message,
    advance_defense_to_approval,
    advance_role_reveal_to_day,
    advance_vote_result_to_night,
    build_client_state,
    can_hear_voice,
    confirm_vote_result,
    get_voice_permissions,
    investigate_police,
    kick_player,
    return_to_lobby,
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
from server.models import (
    FINAL_DEFENSE_SECONDS,
    ROLE_REVEAL_SECONDS,
    SKIP_VOTE_ID,
    VOTE_RESULT_SECONDS,
)
from server.room_manager import RoomManager


class MafiaGameEngineTests(unittest.TestCase):
    def _create_six_player_room(self):
        mgr = RoomManager()
        room, p1 = mgr.create_room("철수")
        _, p2 = mgr.join_room(room.code, "영희")
        _, p3 = mgr.join_room(room.code, "민수")
        _, p4 = mgr.join_room(room.code, "지연")
        _, p5 = mgr.join_room(room.code, "동현")
        _, p6 = mgr.join_room(room.code, "수빈")
        players = [p1, p2, p3, p4, p5, p6]
        return mgr, room, players

    def test_step1_room_creation_4digit_code_and_join_validation(self):
        mgr = RoomManager()
        room, host = mgr.create_room("방장님")
        self.assertRegex(room.code, re.compile(r"^\d{4}$"))
        self.assertEqual(room.host_id, host.id)

        with self.assertRaises(GameError):
            mgr.join_room("123", "테스터")
        with self.assertRaises(GameError):
            mgr.join_room("abcd", "테스터")
        with self.assertRaises(GameError):
            mgr.join_room(room.code, "방장님")  # duplicate nickname

        _, guest = mgr.join_room(room.code, "게스트")
        self.assertEqual(len(room.players), 2)
        self.assertEqual(guest.nickname, "게스트")

    def test_step2_note_privacy_before_start_and_visibility_after_start(self):
        mgr, room, players = self._create_six_player_room()
        p1, p2, p3, *_ = players

        update_player_note(room, p1.id, "말이 많음")
        update_player_note(room, p2.id, "첫날 조용함")
        # p3 leaves note blank (optional)

        # In LOBBY: p1 sees only own note; p2's note is hidden from p1
        state_p1_lobby = build_client_state(room, p1.id)
        notes_seen_by_p1 = {p["id"]: p["note"] for p in state_p1_lobby["players"]}
        self.assertEqual(notes_seen_by_p1[p1.id], "말이 많음")
        self.assertEqual(notes_seen_by_p1[p2.id], "")
        self.assertEqual(notes_seen_by_p1[p3.id], "")

        # Set roles: 2 mafia, 2 doctor, 1 police, 1 citizen
        update_role_config(room, p1.id, {"mafia": 2, "doctor": 2, "police": 1, "citizen": 1})
        start_game(room, p1.id, rng=random.Random(42))

        # After game start: everyone sees all notes under nicknames
        state_p3_game = build_client_state(room, p3.id)
        notes_seen_by_p3 = {p["id"]: p["note"] for p in state_p3_game["players"]}
        self.assertEqual(notes_seen_by_p3[p1.id], "말이 많음")
        self.assertEqual(notes_seen_by_p3[p2.id], "첫날 조용함")
        self.assertEqual(notes_seen_by_p3[p3.id], "")

    def test_step3_same_role_visibility_only(self):
        _, room, players = self._create_six_player_room()
        host = players[0]
        update_role_config(room, host.id, {"mafia": 2, "doctor": 2, "police": 1, "citizen": 1})
        start_game(room, host.id, rng=random.Random(7))

        mafias = [p for p in room.players if p.role == "mafia"]
        doctors = [p for p in room.players if p.role == "doctor"]
        self.assertEqual(len(mafias), 2)
        self.assertEqual(len(doctors), 2)

        m1_state = build_client_state(room, mafias[0].id)
        teammate_ids = {t["id"] for t in m1_state["sameRoleTeammates"]}
        self.assertEqual(teammate_ids, {mafias[0].id, mafias[1].id})

        # Other roles' identities must be strictly hidden (None)
        for p_view in m1_state["players"]:
            if p_view["id"] in teammate_ids:
                self.assertEqual(p_view["role"], "mafia")
            else:
                self.assertIsNone(p_view["role"])

        # Final defense duration is 10s, role reveal auto-advance is 5s, vote result auto-skip is 10s
        self.assertEqual(FINAL_DEFENSE_SECONDS, 10.0)
        self.assertEqual(ROLE_REVEAL_SECONDS, 5.0)
        self.assertEqual(VOTE_RESULT_SECONDS, 10.0)
        self.assertEqual(room.defense_duration_seconds, 10.0)
        self.assertEqual(room.role_reveal_duration_seconds, 5.0)
        self.assertEqual(room.vote_result_duration_seconds, 10.0)
        self.assertGreater(build_client_state(room, host.id)["roleRevealRemainingMs"], 0)
        advance_role_reveal_to_day(room)
        self.assertEqual(room.phase, "DAY_DISCUSSION")
        self.assertEqual(room.day, 1)
        room.phase = "LOBBY"
        start_game(room, host.id, rng=random.Random(7))

        # Citizens must NOT see who shares their role, while thief/detective/soldier are limited to max 1
        for restricted_role in ("thief", "detective", "soldier"):
            with self.assertRaises(GameError):
                update_role_config(
                    room,
                    host.id,
                    {"mafia": 1, "doctor": 1, "police": 1, restricted_role: 2, "citizen": 1},
                )

        room.phase = "LOBBY"
        update_role_config(room, host.id, {"mafia": 1, "police": 1, "citizen": 3, "soldier": 1})
        start_game(room, host.id, rng=random.Random(19))
        citizens = [p for p in room.players if p.role == "citizen"]
        soldier = next(p for p in room.players if p.role == "soldier")
        self.assertEqual(len(citizens), 3)
        for target_p, role_name in ((citizens[0], "citizen"), (soldier, "soldier")):
            view_state = build_client_state(room, target_p.id)
            self.assertEqual([t["id"] for t in view_state["sameRoleTeammates"]], [target_p.id])
            for p_view in view_state["players"]:
                if p_view["id"] == target_p.id:
                    self.assertEqual(p_view["role"], role_name)
                else:
                    self.assertIsNone(p_view["role"])

        # Multiple Police and Doctors MUST see each other
        mgr2 = RoomManager()
        room2, h2 = mgr2.create_room("방장")
        for n in ("유저2", "유저3", "유저4", "유저5", "유저6", "유저7"):
            mgr2.join_room(room2.code, n)
        update_role_config(
            room2,
            h2.id,
            {"mafia": 1, "thief": 1, "police": 2, "doctor": 2, "detective": 1, "soldier": 0, "citizen": 0},
        )
        start_game(room2, h2.id, rng=random.Random(29))
        polices = [p for p in room2.players if p.role == "police"]
        self.assertEqual(len(polices), 2)
        p1_st = build_client_state(room2, polices[0].id)
        self.assertEqual({t["id"] for t in p1_st["sameRoleTeammates"]}, {polices[0].id, polices[1].id})

        # Solo thief & detective only see themselves
        for role_name in ("thief", "detective"):
            solo = next(p for p in room2.players if p.role == role_name)
            st = build_client_state(room2, solo.id)
            self.assertEqual([t["id"] for t in st["sameRoleTeammates"]], [solo.id])
            for p_view in st["players"]:
                if p_view["id"] == solo.id:
                    self.assertEqual(p_view["role"], role_name)
                else:
                    self.assertIsNone(p_view["role"])

    def test_steps_4_to_12_full_lifecycle(self):
        _, room, players = self._create_six_player_room()
        host = players[0]
        # 2 Mafia, 2 Doctor, 1 Police, 1 Citizen (tests multi-mafia, multi-doctor shared choices & citizen exclusion)
        update_role_config(room, host.id, {"mafia": 2, "doctor": 2, "police": 1, "citizen": 1})
        start_game(room, host.id, rng=random.Random(101))
        self.assertEqual(room.phase, "ROLE_REVEAL")

        for p in room.players:
            toggle_role_reveal_ready(room, p.id)

        # Step 4: 1일차 낮 (no vote)
        self.assertEqual(room.phase, "DAY_DISCUSSION")
        self.assertEqual(room.day, 1)
        for p in room.players:
            toggle_day_ready(room, p.id)

        # Transitions to 1일차 밤
        self.assertEqual(room.phase, "NIGHT")
        self.assertEqual(room.day, 1)

        mafias = [p for p in room.players if p.role == "mafia"]
        doctors = [p for p in room.players if p.role == "doctor"]
        police = next(p for p in room.players if p.role == "police")
        citizen = next(p for p in room.players if p.role == "citizen")

        # Secret night chat isolation
        scope_m, msg_m = add_chat_message(room, mafias[0].id, "오늘은 시민 치자", "night", "m1", "20:00")
        self.assertEqual(scope_m, "role:mafia")
        self.assertEqual(len(build_client_state(room, mafias[1].id)["chats"]["night"]), 1)
        self.assertEqual(len(build_client_state(room, doctors[0].id)["chats"]["night"]), 0)

        # Citizen cannot ready or select at night
        with self.assertRaises(GameError):
            select_night_target(room, citizen.id, mafias[0].id)
        with self.assertRaises(GameError):
            toggle_night_ready(room, citizen.id)

        # Step 5: Mafia shared target + reset ready on target change (can even select a mafia)
        select_night_target(room, mafias[0].id, mafias[1].id)
        self.assertEqual(build_client_state(room, mafias[1].id)["nightState"]["targetId"], mafias[1].id)
        toggle_night_ready(room, mafias[0].id)
        self.assertTrue(mafias[0].ready)

        # Mafia 2 changes shared target to citizen -> resets Mafia 1 ready!
        select_night_target(room, mafias[1].id, citizen.id)
        self.assertFalse(mafias[0].ready)
        self.assertEqual(build_client_state(room, mafias[0].id)["nightState"]["targetId"], citizen.id)
        toggle_night_ready(room, mafias[0].id)
        toggle_night_ready(room, mafias[1].id)

        # Step 6: Doctor shared target saves citizen!
        select_night_target(room, doctors[0].id, citizen.id)
        self.assertEqual(build_client_state(room, doctors[1].id)["nightState"]["targetId"], citizen.id)
        toggle_night_ready(room, doctors[0].id)
        toggle_night_ready(room, doctors[1].id)

        # Step 7: Police investigates Mafia -> '조사 성공' & locked for the night
        select_night_target(room, police.id, mafias[0].id)
        with self.assertRaises(GameError):
            toggle_night_ready(room, police.id)  # Must press '조사' first
        investigate_police(room, police.id)
        pol_state = build_client_state(room, police.id)["nightState"]
        self.assertTrue(pol_state["investigated"])
        self.assertEqual(pol_state["result"]["status"], "success")
        self.assertEqual(pol_state["result"]["headline"], "조사 성공")
        with self.assertRaises(GameError):
            select_night_target(room, police.id, mafias[1].id)  # Cannot investigate twice
        toggle_night_ready(room, police.id)

        # Step 8: Citizen didn't need to press ready -> advances to 2일차 낮!
        self.assertEqual(room.phase, "DAY_DISCUSSION")
        self.assertEqual(room.day, 2)
        self.assertEqual(room.last_night_summary["message"], "마피아의 공격이 있었지만 의사가 살려냈습니다.")
        self.assertTrue(citizen.alive)

        # Step 9: 2일차 낮 -> all alive click '투표 시작' -> DAY_VOTE
        for p in room.players:
            toggle_day_ready(room, p.id)
        self.assertEqual(room.phase, "DAY_VOTE")

        # Self-vote allowed & tie vote test: 3 votes for mafias[0], 3 votes for citizen
        submit_vote(room, mafias[0].id, mafias[0].id)  # self-vote!
        submit_vote(room, mafias[1].id, citizen.id)
        submit_vote(room, doctors[0].id, mafias[0].id)
        submit_vote(room, doctors[1].id, citizen.id)
        submit_vote(room, police.id, mafias[0].id)
        submit_vote(room, citizen.id, citizen.id)

        self.assertEqual(room.phase, "VOTE_RESULT")
        self.assertTrue(room.last_vote_summary["isTie"])
        self.assertTrue(all(p.alive for p in room.players))
        # Anonymous votes: tallies contain counts for all 6 players, no voter IDs
        self.assertEqual(len(room.last_vote_summary["tallies"]), 6)
        for tally in room.last_vote_summary["tallies"]:
            self.assertNotIn("voters", tally)

        # Confirm vote result -> 2일차 밤 (Step 10)
        for p in room.players:
            confirm_vote_result(room, p.id)
        self.assertEqual(room.phase, "NIGHT")
        self.assertEqual(room.day, 2)

        # Night 2: Mafia kills citizen, Doctor heals police, Police investigates doctor -> '조사 실패'
        select_night_target(room, mafias[0].id, citizen.id)
        toggle_night_ready(room, mafias[0].id)
        toggle_night_ready(room, mafias[1].id)

        select_night_target(room, doctors[0].id, police.id)
        toggle_night_ready(room, doctors[0].id)
        toggle_night_ready(room, doctors[1].id)

        select_night_target(room, police.id, doctors[0].id)
        investigate_police(room, police.id)
        self.assertEqual(
            build_client_state(room, police.id)["nightState"]["result"]["status"],
            "fail",
        )
        toggle_night_ready(room, police.id)

        # Day 3: citizen was killed! (2 mafia vs 3 citizen team -> game continues)
        self.assertEqual(room.phase, "DAY_DISCUSSION")
        self.assertEqual(room.day, 3)
        self.assertFalse(citizen.alive)
        self.assertIn(citizen.nickname, room.last_night_summary["message"])

        # Vote out mafias[0] (4 votes vs 1 vote)
        for p in room.players:
            if p.alive:
                toggle_day_ready(room, p.id)
        self.assertEqual(room.phase, "DAY_VOTE")

        submit_vote(room, mafias[0].id, police.id)
        submit_vote(room, mafias[1].id, mafias[0].id)
        submit_vote(room, doctors[0].id, mafias[0].id)
        submit_vote(room, doctors[1].id, mafias[0].id)
        submit_vote(room, police.id, mafias[0].id)

        self.assertEqual(room.phase, "FINAL_DEFENSE")
        self.assertEqual(room.accused_player_id, mafias[0].id)
        advance_defense_to_approval(room)
        self.assertEqual(room.phase, "APPROVAL_VOTE")

        submit_approval_vote(room, mafias[1].id, "oppose")
        submit_approval_vote(room, doctors[0].id, "approve")
        submit_approval_vote(room, doctors[1].id, "approve")
        submit_approval_vote(room, police.id, "approve")

        self.assertEqual(room.phase, "VOTE_RESULT")
        self.assertFalse(mafias[0].alive)

        # Night 3: 1 mafia kills police, doctor heals self, alive police still acts during Night 3
        for p in room.players:
            if p.alive:
                confirm_vote_result(room, p.id)
        self.assertEqual(room.phase, "NIGHT")
        self.assertEqual(room.day, 3)

        select_night_target(room, mafias[1].id, police.id)
        toggle_night_ready(room, mafias[1].id)
        select_night_target(room, doctors[0].id, doctors[0].id)
        toggle_night_ready(room, doctors[0].id)
        toggle_night_ready(room, doctors[1].id)
        select_night_target(room, police.id, mafias[1].id)
        investigate_police(room, police.id)
        toggle_night_ready(room, police.id)

        self.assertEqual(room.phase, "DAY_DISCUSSION")
        self.assertEqual(room.day, 4)
        self.assertFalse(police.alive)

        # Day 4: 3-way tie vote (1-1-1) -> enters Night 4 where dead police does NOT block progress
        for p in room.players:
            if p.alive:
                toggle_day_ready(room, p.id)
        submit_vote(room, doctors[0].id, mafias[1].id)
        submit_vote(room, doctors[1].id, doctors[0].id)
        submit_vote(room, mafias[1].id, doctors[1].id)
        self.assertEqual(room.phase, "VOTE_RESULT")
        self.assertTrue(room.last_vote_summary["isTie"])

        for p in room.players:
            if p.alive:
                confirm_vote_result(room, p.id)
        self.assertEqual(room.phase, "NIGHT")
        self.assertEqual(room.day, 4)

        select_night_target(room, mafias[1].id, doctors[0].id)
        toggle_night_ready(room, mafias[1].id)
        select_night_target(room, doctors[0].id, doctors[0].id)
        toggle_night_ready(room, doctors[0].id)
        toggle_night_ready(room, doctors[1].id)
        # Dead citizen and dead police do NOT block Night 4 -> Day 5 starts!
        self.assertEqual(room.phase, "DAY_DISCUSSION")
        self.assertEqual(room.day, 5)

        for p in room.players:
            if p.alive:
                toggle_day_ready(room, p.id)
        submit_vote(room, doctors[0].id, mafias[1].id)
        submit_vote(room, doctors[1].id, mafias[1].id)
        submit_vote(room, mafias[1].id, doctors[0].id)

        self.assertEqual(room.phase, "FINAL_DEFENSE")
        advance_defense_to_approval(room)
        submit_approval_vote(room, doctors[0].id, "approve")
        submit_approval_vote(room, doctors[1].id, "approve")

        # Step 11: All mafia eliminated -> '시민의 승리'
        self.assertEqual(room.phase, "GAME_OVER")
        self.assertEqual(room.winner, "citizen")
        self.assertEqual(room.win_message, "시민의 승리")

        # Step 12: Return to lobby -> role config editable, notes private again
        return_to_lobby(room, host.id)
        self.assertEqual(room.phase, "LOBBY")
        self.assertTrue(all(p.alive and p.role is None for p in room.players))
        update_role_config(room, host.id, {"mafia": 1, "doctor": 1, "police": 1, "citizen": 3})
        self.assertEqual(room.role_config["citizen"], 3)

    def test_step11_mafia_win_when_equal_or_greater_than_citizens(self):
        _, room, players = self._create_six_player_room()
        host = players[0]
        # 2 Mafia, 1 Doctor, 1 Police, 2 Citizens -> kill 2 citizens => 2 Mafia vs 2 Citizen team => Mafia wins!
        update_role_config(room, host.id, {"mafia": 2, "doctor": 1, "police": 1, "citizen": 2})
        start_game(room, host.id, rng=random.Random(11))
        for p in room.players:
            toggle_role_reveal_ready(room, p.id)
        for p in room.players:
            toggle_day_ready(room, p.id)

        mafias = [p for p in room.players if p.role == "mafia"]
        doctor = next(p for p in room.players if p.role == "doctor")
        police = next(p for p in room.players if p.role == "police")
        citizens = [p for p in room.players if p.role == "citizen"]

        # Night 1: kill citizen[0]
        select_night_target(room, mafias[0].id, citizens[0].id)
        toggle_night_ready(room, mafias[0].id)
        toggle_night_ready(room, mafias[1].id)
        select_night_target(room, doctor.id, doctor.id)
        toggle_night_ready(room, doctor.id)
        select_night_target(room, police.id, citizens[1].id)
        investigate_police(room, police.id)
        toggle_night_ready(room, police.id)

        self.assertEqual(room.phase, "DAY_DISCUSSION")
        # Day 2 vote: vote out citizen[1] -> 2 Mafia vs 2 Citizen team (doctor + police) => Mafia wins!
        for p in room.players:
            if p.alive:
                toggle_day_ready(room, p.id)
        for p in room.players:
            if p.alive:
                submit_vote(room, p.id, citizens[1].id)

        self.assertEqual(room.phase, "FINAL_DEFENSE")
        advance_defense_to_approval(room)
        for p in room.players:
            if p.alive and p.id != citizens[1].id:
                submit_approval_vote(room, p.id, "approve")

        self.assertEqual(room.phase, "GAME_OVER")
        self.assertEqual(room.winner, "mafia")
        self.assertEqual(room.win_message, "마피아의 승리")

    def test_ability_notepad_and_vote_skip(self):
        _, room, players = self._create_six_player_room()
        host = players[0]
        update_role_config(room, host.id, {"mafia": 1, "doctor": 1, "police": 1, "citizen": 3})
        start_game(room, host.id, rng=random.Random(24))
        for p in room.players:
            toggle_role_reveal_ready(room, p.id)
        for p in room.players:
            toggle_day_ready(room, p.id)

        mafia = next(p for p in room.players if p.role == "mafia")
        doctor = next(p for p in room.players if p.role == "doctor")
        police = next(p for p in room.players if p.role == "police")
        citizens = [p for p in room.players if p.role == "citizen"]

        # Night 1: mafia targets citizen[0], doctor saves citizen[0], police investigates mafia
        select_night_target(room, mafia.id, citizens[0].id)
        toggle_night_ready(room, mafia.id)
        select_night_target(room, doctor.id, citizens[0].id)
        toggle_night_ready(room, doctor.id)
        select_night_target(room, police.id, mafia.id)
        investigate_police(room, police.id)
        toggle_night_ready(room, police.id)

        # Each special role sees ONLY its own ability log; citizen gets empty list
        m_logs = build_client_state(room, mafia.id)["abilityLogs"]
        d_logs = build_client_state(room, doctor.id)["abilityLogs"]
        p_logs = build_client_state(room, police.id)["abilityLogs"]
        c_logs = build_client_state(room, citizens[0].id)["abilityLogs"]

        self.assertEqual(len(m_logs), 1)
        self.assertEqual(m_logs[0]["targetId"], citizens[0].id)
        self.assertEqual(len(d_logs), 1)
        self.assertEqual(d_logs[0]["targetId"], citizens[0].id)
        self.assertEqual(len(p_logs), 1)
        self.assertEqual(p_logs[0]["targetId"], mafia.id)
        self.assertEqual(p_logs[0]["status"], "success")
        self.assertEqual(c_logs, [])

        # Day 2 vote: 4 players skip, 2 vote for citizens[0] -> skip wins -> nobody eliminated!
        for p in room.players:
            toggle_day_ready(room, p.id)
        submit_vote(room, mafia.id, citizens[0].id)
        submit_vote(room, doctor.id, citizens[0].id)
        submit_vote(room, police.id, SKIP_VOTE_ID)
        for c in citizens:
            submit_vote(room, c.id, SKIP_VOTE_ID)

        self.assertEqual(room.phase, "VOTE_RESULT")
        self.assertEqual(room.last_vote_summary["skipCount"], 4)
        self.assertTrue(room.last_vote_summary["isTie"])
        self.assertIsNone(room.last_vote_summary["eliminatedId"])
        self.assertTrue(all(p.alive for p in room.players))

    def test_soldier_shield_and_detective_investigation(self):
        _, room, players = self._create_six_player_room()
        host = players[0]
        # 1 Mafia, 1 Doctor, 1 Police, 1 Detective, 1 Soldier, 1 Citizen
        update_role_config(
            room,
            host.id,
            {"mafia": 1, "doctor": 1, "police": 1, "detective": 1, "soldier": 1, "citizen": 1},
        )
        start_game(room, host.id, rng=random.Random(99))
        for p in room.players:
            toggle_role_reveal_ready(room, p.id)
        for p in room.players:
            toggle_day_ready(room, p.id)

        mafia = next(p for p in room.players if p.role == "mafia")
        doctor = next(p for p in room.players if p.role == "doctor")
        police = next(p for p in room.players if p.role == "police")
        detective = next(p for p in room.players if p.role == "detective")
        soldier = next(p for p in room.players if p.role == "soldier")
        citizen = next(p for p in room.players if p.role == "citizen")

        # Soldier cannot select or ready at night
        with self.assertRaises(GameError):
            select_night_target(room, soldier.id, mafia.id)
        with self.assertRaises(GameError):
            toggle_night_ready(room, soldier.id)

        # Detective investigates Mafia FIRST and presses ready -> sees "inProgress" while waiting
        select_night_target(room, detective.id, mafia.id)
        toggle_night_ready(room, detective.id)
        self.assertEqual(room.phase, "NIGHT")
        self.assertTrue(build_client_state(room, detective.id)["nightState"]["inProgress"])

        # Before surviving Mafia attack, Soldier role must stay hidden from all other players
        for viewer_p in (mafia, doctor, police, detective, citizen):
            sol_view = next(p for p in build_client_state(room, viewer_p.id)["players"] if p["id"] == soldier.id)
            self.assertIsNone(sol_view["role"])
            self.assertFalse(sol_view["soldierRevealed"])

        # Mafia attacks Soldier; Doctor heals Citizen (so Doctor does NOT save Soldier); Police checks Citizen
        select_night_target(room, mafia.id, soldier.id)
        toggle_night_ready(room, mafia.id)
        select_night_target(room, doctor.id, citizen.id)
        toggle_night_ready(room, doctor.id)
        select_night_target(room, police.id, citizen.id)
        investigate_police(room, police.id)
        toggle_night_ready(room, police.id)

        # Night 1 resolves -> Day 2: Soldier survives (1st time) shown publicly to everyone!
        self.assertEqual(room.phase, "DAY_DISCUSSION")
        self.assertEqual(room.day, 2)
        self.assertTrue(soldier.alive)
        self.assertTrue(soldier.soldier_shield_used)
        self.assertEqual(room.last_night_summary["message"], "마피아의 공격이 있었지만 군인이 버텨냈습니다.")

        # After surviving Mafia attack, ALL players see Soldier's role & roleLabel on player cards!
        for viewer_p in room.players:
            sol_view = next(p for p in build_client_state(room, viewer_p.id)["players"] if p["id"] == soldier.id)
            self.assertEqual(sol_view["role"], "soldier")
            self.assertEqual(sol_view["roleLabel"], "군인")
            self.assertTrue(sol_view["soldierRevealed"])

        soldier_notice = build_client_state(room, soldier.id)["privateMorningNotice"]
        detective_notice = build_client_state(room, detective.id)["privateMorningNotice"]
        self.assertIsNone(soldier_notice)
        self.assertIn(mafia.nickname, detective_notice["message"])
        self.assertIn(soldier.nickname, detective_notice["message"])
        # Privacy: mafia/doctor/police/citizen must not see Detective's private notice
        self.assertIsNone(build_client_state(room, mafia.id)["privateMorningNotice"])
        self.assertIsNone(build_client_state(room, doctor.id)["privateMorningNotice"])
        self.assertIsNone(build_client_state(room, police.id)["privateMorningNotice"])
        self.assertIsNone(build_client_state(room, citizen.id)["privateMorningNotice"])

        # Day 2 vote -> skip all -> Night 2
        for p in room.players:
            toggle_day_ready(room, p.id)
        for p in room.players:
            submit_vote(room, p.id, SKIP_VOTE_ID)
        for p in room.players:
            confirm_vote_result(room, p.id)
        self.assertEqual(room.phase, "NIGHT")
        self.assertEqual(room.day, 2)

        # Night 2: Detective investigates Soldier (passive role) -> fallback shows Detective self!
        # Mafia attacks Soldier a 2nd time without Doctor heal -> Soldier dies now!
        select_night_target(room, detective.id, soldier.id)
        toggle_night_ready(room, detective.id)
        select_night_target(room, mafia.id, soldier.id)
        toggle_night_ready(room, mafia.id)
        select_night_target(room, doctor.id, citizen.id)
        toggle_night_ready(room, doctor.id)
        select_night_target(room, police.id, mafia.id)
        investigate_police(room, police.id)
        toggle_night_ready(room, police.id)

        self.assertEqual(room.phase, "DAY_DISCUSSION")
        self.assertEqual(room.day, 3)
        self.assertFalse(soldier.alive)
        self.assertIn(soldier.nickname, room.last_night_summary["message"])

        det_state = build_client_state(room, detective.id)
        self.assertIn(f"{detective.nickname}님(나)", det_state["privateMorningNotice"]["message"])
        self.assertEqual(len(det_state["abilityLogs"]), 2)
        self.assertIn(f"{detective.nickname}님(나)", det_state["abilityLogs"][1]["summary"])

    def test_secret_chat_restricted_and_defense_approval_rules(self):
        _, room, players = self._create_six_player_room()
        host = players[0]
        update_role_config(
            room,
            host.id,
            {"mafia": 1, "doctor": 1, "police": 1, "detective": 1, "soldier": 1, "citizen": 1},
        )
        start_game(room, host.id, rng=random.Random(55))
        for p in room.players:
            toggle_role_reveal_ready(room, p.id)
        for p in room.players:
            toggle_day_ready(room, p.id)

        mafia = next(p for p in room.players if p.role == "mafia")
        doctor = next(p for p in room.players if p.role == "doctor")
        police = next(p for p in room.players if p.role == "police")
        detective = next(p for p in room.players if p.role == "detective")
        soldier = next(p for p in room.players if p.role == "soldier")
        citizen = next(p for p in room.players if p.role == "citizen")

        # Secret night chat allowed ONLY for mafia, doctor, police
        for allowed_p in (mafia, doctor, police):
            scope, _ = add_chat_message(room, allowed_p.id, "비밀 테스트", "night", f"id-{allowed_p.id}", "21:00")
            self.assertEqual(scope, f"role:{allowed_p.role}")

        for blocked_p in (detective, soldier, citizen):
            with self.assertRaises(GameError):
                add_chat_message(room, blocked_p.id, "차단 테스트", "night", f"id-{blocked_p.id}", "21:00")
            self.assertEqual(build_client_state(room, blocked_p.id)["chats"]["night"], [])

        # Finish Night 1 (Mafia attacks Citizen -> Citizen dies, 5 alive)
        select_night_target(room, mafia.id, citizen.id)
        toggle_night_ready(room, mafia.id)
        select_night_target(room, doctor.id, doctor.id)
        toggle_night_ready(room, doctor.id)
        select_night_target(room, police.id, mafia.id)
        investigate_police(room, police.id)
        toggle_night_ready(room, police.id)
        select_night_target(room, detective.id, mafia.id)
        toggle_night_ready(room, detective.id)

        self.assertEqual(room.phase, "DAY_DISCUSSION")
        for p in room.players:
            if p.alive:
                toggle_day_ready(room, p.id)

        # Day 2 vote: all alive vote for soldier -> FINAL_DEFENSE
        for p in room.players:
            if p.alive:
                submit_vote(room, p.id, soldier.id)

        self.assertEqual(room.phase, "FINAL_DEFENSE")
        self.assertEqual(room.accused_player_id, soldier.id)

        # Only accused (soldier) can speak in day chat during FINAL_DEFENSE
        add_chat_message(room, soldier.id, "저는 군인입니다!", "day", "def-1", "21:05")
        with self.assertRaises(GameError):
            add_chat_message(room, mafia.id, "말 끊기", "day", "def-2", "21:05")

        advance_defense_to_approval(room)
        self.assertEqual(room.phase, "APPROVAL_VOTE")

        # Accused cannot vote in APPROVAL_VOTE
        with self.assertRaises(GameError):
            submit_approval_vote(room, soldier.id, "oppose")

        # 4 remaining voters: 2 approve, 2 oppose (tie -> approve is NOT > oppose -> soldier survives!)
        submit_approval_vote(room, mafia.id, "approve")
        submit_approval_vote(room, doctor.id, "approve")
        submit_approval_vote(room, police.id, "oppose")
        submit_approval_vote(room, detective.id, "oppose")

        self.assertEqual(room.phase, "VOTE_RESULT")
        self.assertTrue(soldier.alive)
        self.assertIn("탈락하지 않았습니다", room.last_vote_summary["message"])

    def test_thief_steal_active_fail_detective_and_mafia_conversion(self):
        mgr = RoomManager()
        room, p1 = mgr.create_room("주인")
        for name in ("철수", "영희", "민수", "지연", "동현", "수빈", "민지"):
            mgr.join_room(room.code, name)

        # Invalid team balance if mafia >= citizen_team (4 >= 3), even excluding thief
        update_role_config(
            room,
            p1.id,
            {"mafia": 4, "thief": 1, "doctor": 1, "police": 1, "detective": 0, "soldier": 0, "citizen": 1},
        )
        with self.assertRaises(GameError):
            start_game(room, p1.id)

        # Valid 8-player setup: 1 Mafia, 1 Thief, 1 Doctor, 1 Police, 1 Detective, 1 Soldier, 2 Citizens
        update_role_config(
            room,
            p1.id,
            {"mafia": 1, "thief": 1, "doctor": 1, "police": 1, "detective": 1, "soldier": 1, "citizen": 2},
        )
        start_game(room, p1.id, rng=random.Random(7))
        for p in room.players:
            toggle_role_reveal_ready(room, p.id)

        mafia = next(p for p in room.players if p.role == "mafia")
        thief = next(p for p in room.players if p.role == "thief")
        doctor = next(p for p in room.players if p.role == "doctor")
        police = next(p for p in room.players if p.role == "police")
        detective = next(p for p in room.players if p.role == "detective")
        citizens = [p for p in room.players if p.role == "citizen"]

        # Non-thief cannot select_thief_target
        with self.assertRaises(GameError):
            select_thief_target(room, mafia.id, police.id)

        # Day 1: Thief steals Police secretly
        select_thief_target(room, thief.id, police.id)
        self.assertEqual(build_client_state(room, thief.id)["me"]["dayThiefTargetId"], police.id)
        self.assertIsNone(build_client_state(room, police.id)["me"]["dayThiefTargetId"])

        for p in room.players:
            toggle_day_ready(room, p.id)
        self.assertEqual(room.phase, "NIGHT")

        # Police is stolen -> gets message and cannot act/ready; Thief acts as Police
        pol_st = build_client_state(room, police.id)
        self.assertTrue(pol_st["nightState"]["stolen"])
        self.assertEqual(pol_st["nightState"]["stolenMessage"], "도둑이 당신의 능력을 훔쳐갔습니다ㅋ")
        with self.assertRaises(GameError):
            select_night_target(room, police.id, mafia.id)
        with self.assertRaises(GameError):
            toggle_night_ready(room, police.id)

        thief_st = build_client_state(room, thief.id)
        self.assertEqual(thief_st["nightState"]["role"], "police")
        self.assertTrue(thief_st["nightState"]["isThiefAction"])
        select_night_target(room, thief.id, mafia.id)
        investigate_police(room, thief.id)
        self.assertEqual(
            build_client_state(room, thief.id)["nightState"]["result"]["status"],
            "success",
        )
        toggle_night_ready(room, thief.id)

        # Detective investigates stolen Police -> treated as no ability (shows Detective self)
        select_night_target(room, detective.id, police.id)
        toggle_night_ready(room, detective.id)
        select_night_target(room, doctor.id, doctor.id)
        toggle_night_ready(room, doctor.id)
        select_night_target(room, mafia.id, citizens[0].id)
        toggle_night_ready(room, mafia.id)

        self.assertEqual(room.phase, "DAY_DISCUSSION")
        self.assertEqual(room.day, 2)
        self.assertFalse(citizens[0].alive)
        # Detective saw stolen Police as no-ability -> Detective self name in message
        det_notice = build_client_state(room, detective.id)["privateMorningNotice"]["message"]
        self.assertIn(f"{detective.nickname}님(나)", det_notice)
        # Real Police notepad remains empty (Thief's investigation was not leaked to Police)
        self.assertEqual(build_client_state(room, police.id)["abilityLogs"], [])
        self.assertEqual(len(build_client_state(room, thief.id)["abilityLogs"]), 1)

        # Day 2: Thief steals alive Citizen -> stealFailed on Night 2
        select_thief_target(room, thief.id, citizens[1].id)
        for p in room.players:
            if p.alive:
                toggle_day_ready(room, p.id)
        for p in room.players:
            if p.alive:
                submit_vote(room, p.id, SKIP_VOTE_ID)
        for p in room.players:
            if p.alive:
                confirm_vote_result(room, p.id)

        self.assertEqual(room.phase, "NIGHT")
        thief_n2 = build_client_state(room, thief.id)["nightState"]
        self.assertTrue(thief_n2["stealFailed"])
        self.assertEqual(thief_n2["stealFailedMessage"], "도둑질 실패")
        # Citizen receives NO stolen message on failed steal
        cit_n2 = build_client_state(room, citizens[1].id)["nightState"]
        self.assertFalse(cit_n2.get("stolen", False))

        # Night 2 completes without needing Thief or Citizen ready
        select_night_target(room, police.id, thief.id)
        investigate_police(room, police.id)
        self.assertFalse(build_client_state(room, police.id)["nightState"]["result"]["isMafia"])
        toggle_night_ready(room, police.id)
        select_night_target(room, detective.id, thief.id)
        toggle_night_ready(room, detective.id)
        select_night_target(room, doctor.id, citizens[1].id)
        toggle_night_ready(room, doctor.id)
        select_night_target(room, mafia.id, citizens[1].id)
        toggle_night_ready(room, mafia.id)

        self.assertEqual(room.phase, "DAY_DISCUSSION")
        self.assertEqual(room.day, 3)
        self.assertTrue(citizens[1].alive)
        self.assertEqual(room.last_night_summary["message"], "마피아의 공격이 있었지만 의사가 살려냈습니다.")
        # Detective saw failed Thief -> no ability -> Detective self
        det_n2_msg = build_client_state(room, detective.id)["privateMorningNotice"]["message"]
        self.assertIn(f"{detective.nickname}님(나)", det_n2_msg)

        # Day 3: Thief targets Mafia -> joins Mafia team without blocking Mafia, acts WITH Mafia, keeps role "thief"!
        select_thief_target(room, thief.id, mafia.id)
        for p in room.players:
            if p.alive:
                toggle_day_ready(room, p.id)
        for p in room.players:
            if p.alive:
                submit_vote(room, p.id, SKIP_VOTE_ID)
        for p in room.players:
            if p.alive:
                confirm_vote_result(room, p.id)

        self.assertEqual(room.phase, "NIGHT")
        mafia_n3 = build_client_state(room, mafia.id)
        thief_n3 = build_client_state(room, thief.id)
        self.assertFalse(mafia_n3["nightState"].get("stolen", False))
        self.assertEqual(mafia_n3["nightState"]["teamBanner"], "도둑과 마피아가 같은 팀이 되었습니다!")
        self.assertEqual(thief_n3["nightState"]["teamBanner"], "도둑과 마피아가 같은 팀이 되었습니다!")
        self.assertEqual(thief_n3["nightState"]["role"], "mafia")

        # Thief can speak in Mafia night secret chat (and sees team notification message)
        mafia_night_chats = build_client_state(room, mafia.id)["chats"]["night"]
        self.assertTrue(any(m["text"] == "도둑과 마피아가 같은 팀이 되었습니다!" for m in mafia_night_chats))
        scope, _ = add_chat_message(room, thief.id, "형님 같이 가시죠", "night", "thief-m-1", "01:10")
        self.assertEqual(scope, "role:mafia")
        self.assertTrue(any(m["text"] == "형님 같이 가시죠" for m in build_client_state(room, mafia.id)["chats"]["night"]))

        # Thief and Mafia share target and BOTH ready up together; Detective investigates Thief -> sees Thief targeted citizens[1]!
        select_night_target(room, thief.id, citizens[1].id)
        self.assertEqual(build_client_state(room, mafia.id)["nightState"]["targetId"], citizens[1].id)
        toggle_night_ready(room, thief.id)
        toggle_night_ready(room, mafia.id)
        select_night_target(room, detective.id, thief.id)
        toggle_night_ready(room, detective.id)
        select_night_target(room, doctor.id, police.id)
        toggle_night_ready(room, doctor.id)
        select_night_target(room, police.id, detective.id)
        investigate_police(room, police.id)
        toggle_night_ready(room, police.id)

        # Night 3 resolves -> citizens[1] dies, Detective learns Thief acted on citizens[1], Thief STILL has role "thief"!
        self.assertEqual(room.phase, "DAY_DISCUSSION")
        self.assertFalse(citizens[1].alive)
        self.assertEqual(thief.role, "thief")
        self.assertTrue(thief.thief_joined_mafia)
        det_n3_msg = build_client_state(room, detective.id)["privateMorningNotice"]["message"]
        self.assertIn(thief.nickname, det_n3_msg)
        self.assertIn(citizens[1].nickname, det_n3_msg)
        teammate_ids = {t["id"] for t in build_client_state(room, thief.id)["sameRoleTeammates"]}
        self.assertEqual(teammate_ids, {mafia.id, thief.id})
        mafia_teammate_ids = {t["id"] for t in build_client_state(room, mafia.id)["sameRoleTeammates"]}
        self.assertEqual(mafia_teammate_ids, {mafia.id, thief.id})

        # On subsequent Day, joined Thief CANNOT steal anymore!
        with self.assertRaises(GameError):
            select_thief_target(room, thief.id, doctor.id)

        # Advance to Night 4 -> joined Thief STILL acts with Mafia and stays in Mafia secret chat!
        for p in room.players:
            if p.alive:
                toggle_day_ready(room, p.id)
        for p in room.players:
            if p.alive:
                submit_vote(room, p.id, SKIP_VOTE_ID)
        for p in room.players:
            if p.alive:
                confirm_vote_result(room, p.id)
        self.assertEqual(room.phase, "NIGHT")
        self.assertEqual(build_client_state(room, thief.id)["nightState"]["role"], "mafia")
        scope4, _ = add_chat_message(room, thief.id, "다음 밤도 함께", "night", "thief-m-2", "01:15")
        self.assertEqual(scope4, "role:mafia")

    def test_thief_excluded_from_mafia_win_headcount_even_after_joining(self):
        # 4-player game: 1 Mafia, 1 Thief, 1 Doctor, 1 Citizen
        # Even after Thief joins Mafia, Thief keeps role "thief" and is excluded from Mafia win headcount!
        mgr = RoomManager()
        room, p1 = mgr.create_room("주인")
        for name in ("영희", "민수", "지연"):
            mgr.join_room(room.code, name)
        update_role_config(room, p1.id, {"mafia": 1, "thief": 1, "doctor": 1, "citizen": 1})
        start_game(room, p1.id, rng=random.Random(11))
        for p in room.players:
            toggle_role_reveal_ready(room, p.id)

        mafia = next(p for p in room.players if p.role == "mafia")
        thief = next(p for p in room.players if p.role == "thief")
        doctor = next(p for p in room.players if p.role == "doctor")
        citizen = next(p for p in room.players if p.role == "citizen")

        # Day 1: Thief targets Mafia -> Night 1 Doctor saves Citizen -> 1 Mafia + 1 Joined Thief vs 2 Citizens
        # Mafia does NOT auto-win because Thief is excluded (1 < 2)!
        select_thief_target(room, thief.id, mafia.id)
        for p in room.players:
            toggle_day_ready(room, p.id)
        select_night_target(room, thief.id, citizen.id)
        toggle_night_ready(room, thief.id)
        toggle_night_ready(room, mafia.id)
        select_night_target(room, doctor.id, citizen.id)
        toggle_night_ready(room, doctor.id)

        self.assertEqual(room.phase, "DAY_DISCUSSION")
        self.assertIsNone(room.winner)
        self.assertEqual(thief.role, "thief")
        self.assertTrue(thief.thief_joined_mafia)

        # Day 2 vote skip -> Night 2: Doctor dies -> 1 Mafia vs 1 Citizen (1 >= 1) -> Mafia wins!
        for p in room.players:
            toggle_day_ready(room, p.id)
        for p in room.players:
            submit_vote(room, p.id, SKIP_VOTE_ID)
        for p in room.players:
            confirm_vote_result(room, p.id)

        select_night_target(room, mafia.id, doctor.id)
        toggle_night_ready(room, mafia.id)
        toggle_night_ready(room, thief.id)
        select_night_target(room, doctor.id, citizen.id)
        toggle_night_ready(room, doctor.id)
        self.assertEqual(room.phase, "GAME_OVER")
        self.assertEqual(room.winner, "mafia")
        self.assertEqual(thief.role, "thief")

    def test_spectator_minigame_score_validation_and_projection(self):
        _, room, players = self._create_six_player_room()
        update_role_config(
            room,
            players[0].id,
            {"mafia": 1, "doctor": 1, "police": 1, "citizen": 3},
        )
        start_game(room, players[0].id, rng=random.Random(3))

        # Cannot submit in ROLE_REVEAL while alive
        with self.assertRaises(GameError):
            submit_minigame_score(room, players[0].id, 100)

        for p in players:
            toggle_role_reveal_ready(room, p.id)

        mafia = next(p for p in players if p.role == "mafia")
        doctor = next(p for p in players if p.role == "doctor")
        police = next(p for p in players if p.role == "police")
        citizens = [p for p in players if p.role == "citizen"]

        for p in players:
            toggle_day_ready(room, p.id)
        select_night_target(room, mafia.id, citizens[0].id)
        toggle_night_ready(room, mafia.id)
        select_night_target(room, doctor.id, doctor.id)
        toggle_night_ready(room, doctor.id)
        select_night_target(room, police.id, doctor.id)
        investigate_police(room, police.id)
        toggle_night_ready(room, police.id)

        dead_player = citizens[0]
        self.assertFalse(dead_player.alive)

        # Invalid scores rejected
        for bad in (-1, True, "250", 100000):
            with self.assertRaises(GameError):
                submit_minigame_score(room, dead_player.id, bad)

        # Valid score updates state projection for all players
        self.assertTrue(submit_minigame_score(room, dead_player.id, 240))
        self.assertFalse(submit_minigame_score(room, dead_player.id, 150))
        self.assertTrue(submit_minigame_score(room, dead_player.id, 410))

        dead_view = build_client_state(room, dead_player.id)
        self.assertEqual(dead_view["me"]["minigameBestScore"], 410)
        other_view = build_client_state(room, doctor.id)
        dead_entry = next(p for p in other_view["players"] if p["id"] == dead_player.id)
        self.assertEqual(dead_entry["minigameBestScore"], 410)

        # Reaction speed test: alive rejected, lower ms wins, slower ignored
        with self.assertRaises(GameError):
            submit_reaction_score(room, doctor.id, 190)
        for bad_ms in (0, -5, True, "180", 60001):
            with self.assertRaises(GameError):
                submit_reaction_score(room, dead_player.id, bad_ms)

        self.assertTrue(submit_reaction_score(room, dead_player.id, 245))
        self.assertFalse(submit_reaction_score(room, dead_player.id, 300))
        self.assertTrue(submit_reaction_score(room, dead_player.id, 182))
        self.assertEqual(build_client_state(room, dead_player.id)["me"]["reactionBestMs"], 182)
        other_entry = next(p for p in build_client_state(room, doctor.id)["players"] if p["id"] == dead_player.id)
        self.assertEqual(other_entry["reactionBestMs"], 182)

    def test_host_kick_player_lobby_and_midgame(self):
        mgr, room, players = self._create_six_player_room()
        host, p2, p3, p4, p5, p6 = players

        # Non-host or self-kick rejected
        with self.assertRaises(GameError):
            kick_player(room, p2.id, p3.id)
        with self.assertRaises(GameError):
            kick_player(room, host.id, host.id)

        # Kick in LOBBY removes player completely
        kick_player(room, host.id, p6.id)
        self.assertEqual(len(room.players), 5)
        self.assertNotIn(p6.id, [p.id for p in room.players])

        # Start 5-player game and test mid-game kick clears votes/night targets cleanly
        update_role_config(room, host.id, {"mafia": 1, "doctor": 1, "police": 1, "citizen": 2})
        start_game(room, host.id, rng=random.Random(5))
        for p in list(room.players):
            toggle_role_reveal_ready(room, p.id)

        mafia = next(p for p in room.players if p.role == "mafia")
        doctor = next(p for p in room.players if p.role == "doctor")
        police = next(p for p in room.players if p.role == "police")
        citizens = [p for p in room.players if p.role == "citizen"]
        target_cit = citizens[0] if citizens[0].id != host.id else citizens[1]

        # Advance to Night 1, Mafia selects target_cit, then host kicks target_cit
        for p in list(room.players):
            toggle_day_ready(room, p.id)
        select_night_target(room, mafia.id, target_cit.id)
        toggle_night_ready(room, mafia.id)
        if doctor.id != host.id and mafia.id != host.id:
            kick_player(room, host.id, target_cit.id)
            self.assertIsNone(room.night_actions.mafia_target)
            self.assertFalse(mafia.ready)

        # Kicking the last Mafia ends the game cleanly with Citizen win
        if mafia.id != host.id:
            kick_player(room, host.id, mafia.id)
            self.assertEqual(room.phase, "GAME_OVER")
            self.assertEqual(room.winner, "citizen")
        else:
            # Transfer host check wouldn't occur here; instead kick remaining citizen so Mafia wins
            alive_cits = [p for p in room.players if p.alive and p.role != "mafia"]
            for c in alive_cits[1:]:
                kick_player(room, host.id, c.id)
            self.assertEqual(room.phase, "GAME_OVER")
            self.assertEqual(room.winner, "mafia")

    def test_day_ready_vote_start_and_vote_submit_cannot_cancel(self):
        _, room, players = self._create_six_player_room()
        update_role_config(
            room,
            players[0].id,
            {"mafia": 1, "doctor": 1, "police": 1, "citizen": 3},
        )
        start_game(room, players[0].id, rng=random.Random(7))
        for p in players:
            toggle_role_reveal_ready(room, p.id)

        # Day 1: 준비 완료 cannot be cancelled once pressed
        self.assertEqual(room.phase, "DAY_DISCUSSION")
        self.assertEqual(room.day, 1)
        toggle_day_ready(room, players[0].id)
        self.assertTrue(players[0].ready)
        with self.assertRaises(GameError):
            toggle_day_ready(room, players[0].id)
        self.assertTrue(players[0].ready)

        for p in players[1:]:
            toggle_day_ready(room, p.id)
        self.assertEqual(room.phase, "NIGHT")

        # Night 1 finishes -> Day 2
        mafia = next(p for p in players if p.role == "mafia")
        doctor = next(p for p in players if p.role == "doctor")
        police = next(p for p in players if p.role == "police")
        select_night_target(room, mafia.id, doctor.id)
        toggle_night_ready(room, mafia.id)
        select_night_target(room, doctor.id, doctor.id)
        toggle_night_ready(room, doctor.id)
        select_night_target(room, police.id, doctor.id)
        investigate_police(room, police.id)
        toggle_night_ready(room, police.id)
        self.assertEqual(room.phase, "DAY_DISCUSSION")
        self.assertEqual(room.day, 2)

        # Day 2: 투표 시작 cannot be cancelled once pressed
        toggle_day_ready(room, players[0].id)
        self.assertTrue(players[0].ready)
        with self.assertRaises(GameError):
            toggle_day_ready(room, players[0].id)
        self.assertTrue(players[0].ready)

        for p in players[1:]:
            toggle_day_ready(room, p.id)
        self.assertEqual(room.phase, "DAY_VOTE")

        # Day 2 Vote: 투표 완료 / 스킵 cannot be cancelled or changed once pressed
        submit_vote(room, players[0].id, players[1].id)
        self.assertTrue(players[0].ready)
        with self.assertRaises(GameError):
            submit_vote(room, players[0].id, players[2].id)
        with self.assertRaises(GameError):
            submit_vote(room, players[0].id, SKIP_VOTE_ID)
        self.assertEqual(room.votes[players[0].id], players[1].id)

    def test_voice_permissions_and_status_across_phases(self):
        mgr, room, players = self._create_six_player_room()
        _, p7 = mgr.join_room(room.code, "태오")
        _, p8 = mgr.join_room(room.code, "하은")
        all_players = players + [p7, p8]
        host = all_players[0]

        # Invalid micOn type raises GameError; valid bool updates micOn in me & players
        with self.assertRaises(GameError):
            update_voice_status(room, host.id, "true")
        self.assertTrue(update_voice_status(room, host.id, True))
        lobby_state = build_client_state(room, p7.id)
        self.assertTrue(build_client_state(room, host.id)["me"]["micOn"])
        self.assertTrue(next(p for p in lobby_state["players"] if p["id"] == host.id)["micOn"])
        self.assertFalse(lobby_state["me"]["micOn"])

        # LOBBY: everyone can speak and hear everyone else
        lobby_voice = lobby_state["voice"]
        self.assertTrue(lobby_voice["canSpeak"])
        other_ids = {p.id for p in all_players if p.id != p7.id}
        self.assertEqual(set(lobby_voice["audibleFromIds"]), other_ids)
        self.assertEqual(set(lobby_voice["deliverToIds"]), other_ids)

        # Configure 8 roles: 2 mafia, 2 doctor, 1 police, 1 detective, 1 thief, 1 citizen
        update_role_config(
            room,
            host.id,
            {"mafia": 2, "doctor": 2, "police": 1, "detective": 1, "thief": 1, "citizen": 1},
        )
        start_game(room, host.id, rng=random.Random(101))
        for p in room.players:
            toggle_role_reveal_ready(room, p.id)
        self.assertEqual(room.phase, "DAY_DISCUSSION")

        mafias = [p for p in room.players if p.role == "mafia"]
        doctors = [p for p in room.players if p.role == "doctor"]
        police = next(p for p in room.players if p.role == "police")
        detective = next(p for p in room.players if p.role == "detective")
        thief = next(p for p in room.players if p.role == "thief")
        citizen = next(p for p in room.players if p.role == "citizen")

        # Day 1: Thief steals citizen (fails) so Thief remains non-joined passive at Night 1
        select_thief_target(room, thief.id, citizen.id)
        for p in room.players:
            toggle_day_ready(room, p.id)
        self.assertEqual(room.phase, "NIGHT")

        # NIGHT 1: mafia<->mafia, doctor<->doctor, police isolated, passive roles auto-muted
        self.assertTrue(can_hear_voice(room, mafias[0], mafias[1]))
        self.assertFalse(can_hear_voice(room, mafias[0], doctors[0]))
        self.assertFalse(can_hear_voice(room, mafias[0], police))
        self.assertTrue(can_hear_voice(room, doctors[0], doctors[1]))
        self.assertFalse(can_hear_voice(room, doctors[0], thief))

        for passive in (citizen, detective, thief):
            v = get_voice_permissions(room, passive)
            self.assertFalse(v["canSpeak"])
            self.assertEqual(v["audibleFromIds"], [])
            self.assertEqual(v["deliverToIds"], [])

        police_voice = get_voice_permissions(room, police)
        self.assertTrue(police_voice["canSpeak"])
        self.assertEqual(police_voice["audibleFromIds"], [])
        self.assertEqual(police_voice["deliverToIds"], [])

        # Finish Night 1: Mafia kills citizen (citizen dies -> 1 eliminated)
        select_night_target(room, mafias[0].id, citizen.id)
        for m in mafias:
            toggle_night_ready(room, m.id)
        select_night_target(room, doctors[0].id, doctors[0].id)
        for d in doctors:
            toggle_night_ready(room, d.id)
        select_night_target(room, police.id, mafias[0].id)
        investigate_police(room, police.id)
        toggle_night_ready(room, police.id)
        select_night_target(room, detective.id, mafias[0].id)
        toggle_night_ready(room, detective.id)
        self.assertEqual(room.phase, "DAY_DISCUSSION")
        self.assertFalse(citizen.alive)

        # Day 2: Thief steals Mafia -> gains mafia secret voice group starting Night 2
        select_thief_target(room, thief.id, mafias[0].id)
        for p in room.players:
            if p.alive:
                toggle_day_ready(room, p.id)
        self.assertEqual(room.phase, "DAY_VOTE")

        # Day 2 Vote: all alive vote detective -> FINAL_DEFENSE
        for p in room.players:
            if p.alive:
                submit_vote(room, p.id, detective.id)
        self.assertEqual(room.phase, "FINAL_DEFENSE")
        self.assertEqual(room.accused_player_id, detective.id)

        # FINAL_DEFENSE: ONLY accused alive player can speak openly; other alive auto-muted; dead speaks to dead only (none here? citizen dead!)
        accused_voice = get_voice_permissions(room, detective)
        self.assertTrue(accused_voice["canSpeak"])
        self.assertEqual(len(accused_voice["deliverToIds"]), len(all_players) - 1)
        for other_alive in (mafias[0], doctors[0], police, thief):
            ov = get_voice_permissions(room, other_alive)
            self.assertFalse(ov["canSpeak"])
            self.assertEqual(ov["deliverToIds"], [])
            # Alive listeners still hear accused detective
            self.assertEqual(ov["audibleFromIds"], [detective.id])
        # Dead citizen hears accused defense, cannot speak to any alive player
        dead_voice_def = get_voice_permissions(room, citizen)
        self.assertTrue(dead_voice_def["canSpeak"])
        self.assertEqual(dead_voice_def["deliverToIds"], [])
        self.assertEqual(dead_voice_def["audibleFromIds"], [detective.id])

        # Eliminate detective via APPROVAL_VOTE -> 2 eliminated (citizen & detective)
        advance_defense_to_approval(room)
        for p in room.players:
            if p.alive and p.id != detective.id:
                submit_approval_vote(room, p.id, "approve")
        self.assertEqual(room.phase, "VOTE_RESULT")
        self.assertFalse(detective.alive)
        advance_vote_result_to_night(room)
        self.assertEqual(room.phase, "NIGHT")

        # NIGHT 2: thief now shares mafia secret voice with mafias; 2 dead players hear ONLY each other
        mafia_group_ids = {mafias[0].id, mafias[1].id, thief.id}
        thief_voice = get_voice_permissions(room, thief)
        self.assertTrue(thief_voice["canSpeak"])
        self.assertEqual(set(thief_voice["audibleFromIds"]), mafia_group_ids - {thief.id})
        self.assertEqual(set(thief_voice["deliverToIds"]), mafia_group_ids - {thief.id})
        self.assertEqual(set(get_voice_permissions(room, mafias[0])["audibleFromIds"]), mafia_group_ids - {mafias[0].id})

        for dead_p, other_dead in ((citizen, detective), (detective, citizen)):
            dv = get_voice_permissions(room, dead_p)
            self.assertTrue(dv["canSpeak"])
            self.assertEqual(dv["audibleFromIds"], [other_dead.id])
            self.assertEqual(dv["deliverToIds"], [other_dead.id])
            for alive_p in (mafias[0], doctors[0], police, thief):
                self.assertFalse(can_hear_voice(room, dead_p, alive_p))

        # Night 2 ends with doctor save on police -> Day 3 DAY_DISCUSSION
        select_night_target(room, mafias[0].id, police.id)
        for m in mafias + [thief]:
            toggle_night_ready(room, m.id)
        select_night_target(room, doctors[0].id, police.id)
        for d in doctors:
            toggle_night_ready(room, d.id)
        select_night_target(room, police.id, doctors[0].id)
        investigate_police(room, police.id)
        toggle_night_ready(room, police.id)
        self.assertEqual(room.phase, "DAY_DISCUSSION")

        # Day 3 DAY_DISCUSSION: alive speaks to all (dead+alive); dead speaks ONLY to dead
        citizen_day = get_voice_permissions(room, citizen)
        self.assertEqual(citizen_day["deliverToIds"], [detective.id])
        self.assertEqual(set(citizen_day["audibleFromIds"]), {p.id for p in all_players if p.id != citizen.id})
        alive_day = get_voice_permissions(room, police)
        self.assertTrue(alive_day["canSpeak"])
        self.assertEqual(set(alive_day["deliverToIds"]), {p.id for p in all_players if p.id != police.id})
        self.assertNotIn(citizen.id, alive_day["audibleFromIds"])
        self.assertNotIn(detective.id, alive_day["audibleFromIds"])

        # Eliminate police by vote -> 2 mafia vs 2 doctors -> GAME_OVER
        for p in room.players:
            if p.alive:
                toggle_day_ready(room, p.id)
        for p in room.players:
            if p.alive:
                submit_vote(room, p.id, police.id)
        advance_defense_to_approval(room)
        for p in room.players:
            if p.alive and p.id != police.id:
                submit_approval_vote(room, p.id, "approve")
        self.assertEqual(room.phase, "GAME_OVER")

        # GAME_OVER: everyone hears everyone again (even previously eliminated players)
        go_citizen = get_voice_permissions(room, citizen)
        self.assertTrue(go_citizen["canSpeak"])
        self.assertEqual(set(go_citizen["deliverToIds"]), {p.id for p in all_players if p.id != citizen.id})
        self.assertEqual(set(go_citizen["audibleFromIds"]), {p.id for p in all_players if p.id != citizen.id})


if __name__ == "__main__":
    unittest.main()
