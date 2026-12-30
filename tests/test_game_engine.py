"""Unit tests for all 12 Mafia game specifications and security projections."""

from __future__ import annotations

import random
import re
import unittest

from server.game_engine import (
    GameError,
    add_chat_message,
    advance_defense_to_approval,
    build_client_state,
    confirm_vote_result,
    investigate_police,
    return_to_lobby,
    select_night_target,
    start_game,
    submit_approval_vote,
    submit_vote,
    toggle_day_ready,
    toggle_night_ready,
    toggle_role_reveal_ready,
    update_player_note,
    update_role_config,
)
from server.models import SKIP_VOTE_ID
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

        # Citizens must NOT see who other Citizens are
        room.phase = "LOBBY"
        update_role_config(room, host.id, {"mafia": 1, "doctor": 1, "police": 1, "citizen": 3})
        start_game(room, host.id, rng=random.Random(19))
        citizens = [p for p in room.players if p.role == "citizen"]
        self.assertEqual(len(citizens), 3)
        c1_state = build_client_state(room, citizens[0].id)
        self.assertEqual([t["id"] for t in c1_state["sameRoleTeammates"]], [citizens[0].id])
        for p_view in c1_state["players"]:
            if p_view["id"] == citizens[0].id:
                self.assertEqual(p_view["role"], "citizen")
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
        self.assertEqual(room.last_night_summary["message"], "이번 밤에는 아무도 죽지 않았습니다.")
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

        # Mafia attacks Soldier; Doctor heals Citizen (so Doctor does NOT save Soldier); Police checks Citizen
        select_night_target(room, mafia.id, soldier.id)
        toggle_night_ready(room, mafia.id)
        select_night_target(room, doctor.id, citizen.id)
        toggle_night_ready(room, doctor.id)
        select_night_target(room, police.id, citizen.id)
        investigate_police(room, police.id)
        toggle_night_ready(room, police.id)

        # Night 1 resolves -> Day 2: Soldier survives (1st time), Detective learns Mafia targeted Soldier!
        self.assertEqual(room.phase, "DAY_DISCUSSION")
        self.assertEqual(room.day, 2)
        self.assertTrue(soldier.alive)
        self.assertTrue(soldier.soldier_shield_used)
        self.assertEqual(room.last_night_summary["message"], "이번 밤에는 아무도 죽지 않았습니다.")

        soldier_notice = build_client_state(room, soldier.id)["privateMorningNotice"]
        detective_notice = build_client_state(room, detective.id)["privateMorningNotice"]
        self.assertEqual(soldier_notice["message"], "마피아의 공격이 있었지만 살아남았습니다.")
        self.assertIn(mafia.nickname, detective_notice["message"])
        self.assertIn(soldier.nickname, detective_notice["message"])
        # Privacy: mafia/doctor/police/citizen must not see Soldier's or Detective's private notice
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


if __name__ == "__main__":
    unittest.main()
