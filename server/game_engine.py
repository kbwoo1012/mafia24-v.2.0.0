"""Pure game state machine and privacy-preserving state projections."""

from __future__ import annotations

import random
import time
from typing import Iterable

from .models import (
    ABILITY_ROLES,
    CITIZEN_TEAM_ROLES,
    MAX_CHAT_LENGTH,
    MAX_NICKNAME_LENGTH,
    MAX_NOTE_LENGTH,
    PASSIVE_ROLES,
    ROLES,
    ROLE_DESCRIPTIONS,
    ROLE_LABELS,
    SECRET_CHAT_ROLES,
    SKIP_VOTE_ID,
    NightActions,
    Player,
    Room,
)


class GameError(Exception):
    """Domain validation or state-transition error."""


def recommend_role_config(player_count: int) -> dict[str, int]:
    """Return a balanced default role distribution for the given player count."""
    base = {role: 0 for role in ROLES}
    if player_count <= 0:
        base["mafia"] = 1
        return base
    if player_count <= 2:
        base["mafia"] = 1
        base["citizen"] = max(0, player_count - 1)
        return base
    if player_count == 3:
        return {**base, "mafia": 1, "doctor": 1, "citizen": 1}
    if player_count == 4:
        return {**base, "mafia": 1, "doctor": 1, "police": 1, "citizen": 1}
    if player_count == 5:
        return {**base, "mafia": 1, "doctor": 1, "police": 1, "detective": 1, "citizen": 1}

    mafia = max(1, player_count // 4)
    while mafia >= (player_count - mafia):
        mafia -= 1
    remaining = player_count - mafia
    doctor = 1 if remaining >= 2 else 0
    remaining -= doctor
    police = 1 if remaining >= 1 else 0
    remaining -= police
    detective = 1 if remaining >= 1 else 0
    remaining -= detective
    soldier = 1 if remaining >= 1 else 0
    remaining -= soldier
    return {
        "mafia": mafia,
        "doctor": doctor,
        "police": police,
        "detective": detective,
        "soldier": soldier,
        "citizen": remaining,
    }


def validate_role_config(room: Room, config: dict[str, int] | None = None) -> tuple[bool, str | None]:
    """Validate that role counts match player count and satisfy start conditions."""
    cfg = config if config is not None else room.role_config
    for role in ROLES:
        val = cfg.get(role, 0)
        if not isinstance(val, int) or isinstance(val, bool) or val < 0:
            return False, f"{ROLE_LABELS[role]} 인원은 0 이상의 정수여야 합니다."

    total = sum(cfg.get(r, 0) for r in ROLES)
    player_count = len(room.players)
    if player_count < 3:
        return False, "게임을 시작하려면 최소 3명 이상의 플레이어가 필요합니다."
    if total != player_count:
        return False, f"직업 인원 합계({total}명)가 현재 인원({player_count}명)과 같아야 합니다."
    if cfg.get("mafia", 0) < 1:
        return False, "마피아는 최소 1명 이상이어야 합니다."

    citizen_team = sum(cfg.get(r, 0) for r in CITIZEN_TEAM_ROLES)
    if citizen_team <= cfg.get("mafia", 0):
        return False, "시민 팀 인원이 마피아 팀보다 많아야 합니다."

    return True, None


def sanitize_nickname(raw: str) -> str:
    nickname = (raw or "").strip()
    if not nickname:
        raise GameError("닉네임을 입력해 주세요.")
    if len(nickname) > MAX_NICKNAME_LENGTH:
        raise GameError(f"닉네임은 최대 {MAX_NICKNAME_LENGTH}자까지 입력할 수 있습니다.")
    return nickname


def sanitize_note(raw: str) -> str:
    note = (raw or "").strip()
    if len(note) > MAX_NOTE_LENGTH:
        raise GameError(f"특이 사항은 최대 {MAX_NOTE_LENGTH}자까지 입력할 수 있습니다.")
    return note


def get_player(room: Room, player_id: str) -> Player:
    for player in room.players:
        if player.id == player_id:
            return player
    raise GameError("플레이어를 찾을 수 없습니다.")


def _require_host(room: Room, actor_id: str) -> Player:
    player = get_player(room, actor_id)
    if room.host_id != player.id:
        raise GameError("방장만 사용할 수 있는 기능입니다.")
    return player


def _alive_players(room: Room) -> list[Player]:
    return [p for p in room.players if p.alive]


def _reset_ready(players: Iterable[Player]) -> None:
    for player in players:
        player.ready = False


def update_role_config(room: Room, actor_id: str, new_config: dict[str, int]) -> None:
    if room.phase != "LOBBY":
        raise GameError("대기실에서만 직업 인원을 설정할 수 있습니다.")
    _require_host(room, actor_id)

    parsed: dict[str, int] = {}
    for role in ROLES:
        raw_val = new_config.get(role, 0)
        if isinstance(raw_val, bool) or not isinstance(raw_val, int) or raw_val < 0:
            raise GameError(f"{ROLE_LABELS[role]} 인원은 0 이상의 정수여야 합니다.")
        parsed[role] = raw_val
    room.role_config = parsed


def update_player_note(room: Room, player_id: str, raw_note: str) -> None:
    if room.phase != "LOBBY":
        raise GameError("게임 시작 전에만 특이 사항을 수정할 수 있습니다.")
    player = get_player(room, player_id)
    player.note = sanitize_note(raw_note)


def start_game(room: Room, actor_id: str, rng: random.Random | None = None) -> None:
    if room.phase != "LOBBY":
        raise GameError("이미 게임이 진행 중입니다.")
    _require_host(room, actor_id)

    ok, err = validate_role_config(room)
    if not ok:
        raise GameError(err or "직업 설정을 확인해 주세요.")

    role_pool: list[str] = []
    for role in ROLES:
        role_pool.extend([role] * room.role_config.get(role, 0))

    shuffler = rng or random
    shuffler.shuffle(role_pool)

    for player, assigned_role in zip(room.players, role_pool):
        player.role = assigned_role  # type: ignore[assignment]
        player.alive = True
        player.ready = False
        player.soldier_shield_used = False

    room.day = 1
    room.phase = "ROLE_REVEAL"
    room.votes = {}
    room.approval_votes = {}
    room.accused_player_id = None
    room.defense_ends_at = None
    room.night_actions = NightActions()
    room.ability_logs = {role: [] for role in ABILITY_ROLES}
    room.private_morning_notices = {}
    room.last_night_summary = None
    room.last_vote_summary = None
    room.winner = None
    room.win_message = None
    room.day_chat = []
    room.night_chats = {role: [] for role in SECRET_CHAT_ROLES}
    room.dead_chat = []
    room.night_notice_by_role = {}


def toggle_role_reveal_ready(room: Room, player_id: str) -> None:
    if room.phase != "ROLE_REVEAL":
        raise GameError("현재 직업 확인 단계가 아닙니다.")
    player = get_player(room, player_id)
    player.ready = not player.ready

    if all(p.ready for p in room.players):
        _reset_ready(room.players)
        room.phase = "DAY_DISCUSSION"
        room.day = 1


def toggle_day_ready(room: Room, player_id: str) -> None:
    if room.phase != "DAY_DISCUSSION":
        raise GameError("현재 낮 토론 단계가 아닙니다.")
    player = get_player(room, player_id)
    if not player.alive:
        raise GameError("탈락한 플레이어는 행동할 수 없습니다.")

    player.ready = not player.ready
    alive = _alive_players(room)
    if alive and all(p.ready for p in alive):
        _reset_ready(room.players)
        room.private_morning_notices = {}
        if room.day == 1:
            _enter_night(room)
        else:
            room.votes = {}
            room.phase = "DAY_VOTE"


def submit_vote(room: Room, player_id: str, target_id: str) -> None:
    if room.phase != "DAY_VOTE":
        raise GameError("현재 투표 단계가 아닙니다.")
    voter = get_player(room, player_id)
    if not voter.alive:
        raise GameError("탈락한 플레이어는 투표할 수 없습니다.")

    if target_id == SKIP_VOTE_ID:
        room.votes[voter.id] = SKIP_VOTE_ID
    else:
        target = get_player(room, target_id)
        if not target.alive:
            raise GameError("이미 탈락한 플레이어에게는 투표할 수 없습니다.")
        room.votes[voter.id] = target.id

    voter.ready = True

    alive = _alive_players(room)
    if alive and all(p.ready for p in alive):
        _resolve_votes(room)


def _resolve_votes(room: Room) -> None:
    alive = _alive_players(room)
    counts: dict[str, int] = {p.id: 0 for p in alive}
    skip_count = 0
    for target_id in room.votes.values():
        if target_id == SKIP_VOTE_ID:
            skip_count += 1
        elif target_id in counts:
            counts[target_id] += 1

    tallies = [
        {
            "playerId": p.id,
            "nickname": p.nickname,
            "note": p.note,
            "votes": counts[p.id],
        }
        for p in alive
    ]
    tallies.sort(key=lambda item: item["votes"], reverse=True)

    max_votes = max((t["votes"] for t in tallies), default=0)
    top_candidates = [t for t in tallies if t["votes"] == max_votes]

    room.votes = {}
    room.approval_votes = {}
    _reset_ready(room.players)

    if max_votes == 0:
        room.accused_player_id = None
        room.defense_ends_at = None
        room.last_vote_summary = {
            "isTie": True,
            "eliminatedId": None,
            "eliminatedNickname": None,
            "skipCount": skip_count,
            "message": "모든 플레이어가 투표를 스킵하여 아무도 탈락하지 않았습니다.",
            "tallies": tallies,
        }
        room.phase = "VOTE_RESULT"
        return

    if skip_count > max_votes:
        room.accused_player_id = None
        room.defense_ends_at = None
        room.last_vote_summary = {
            "isTie": True,
            "eliminatedId": None,
            "eliminatedNickname": None,
            "skipCount": skip_count,
            "message": f"스킵({skip_count}표)이 가장 많아 아무도 탈락하지 않았습니다.",
            "tallies": tallies,
        }
        room.phase = "VOTE_RESULT"
        return

    if skip_count == max_votes:
        room.accused_player_id = None
        room.defense_ends_at = None
        room.last_vote_summary = {
            "isTie": True,
            "eliminatedId": None,
            "eliminatedNickname": None,
            "skipCount": skip_count,
            "message": f"스킵({skip_count}표)과 동점이 나와 아무도 탈락하지 않았습니다.",
            "tallies": tallies,
        }
        room.phase = "VOTE_RESULT"
        return

    if len(top_candidates) > 1:
        room.accused_player_id = None
        room.defense_ends_at = None
        room.last_vote_summary = {
            "isTie": True,
            "eliminatedId": None,
            "eliminatedNickname": None,
            "skipCount": skip_count,
            "message": "동점이 나와 아무도 탈락하지 않았습니다.",
            "tallies": tallies,
        }
        room.phase = "VOTE_RESULT"
        return

    # Single highest-voted player enters 20-second Final Defense before Approval Vote.
    accused_entry = top_candidates[0]
    accused_player = get_player(room, accused_entry["playerId"])
    room.accused_player_id = accused_player.id
    room.defense_ends_at = time.monotonic() + room.defense_duration_seconds
    room.last_vote_summary = {
        "isTie": False,
        "eliminatedId": None,
        "eliminatedNickname": None,
        "accusedId": accused_player.id,
        "accusedNickname": accused_player.nickname,
        "skipCount": skip_count,
        "message": f"{accused_player.nickname}님이 최다 득표({max_votes}표)로 지목되었습니다.",
        "tallies": tallies,
    }
    room.phase = "FINAL_DEFENSE"


def advance_defense_to_approval(room: Room) -> None:
    """Transition from FINAL_DEFENSE to APPROVAL_VOTE once the 20s timer expires."""
    if room.phase != "FINAL_DEFENSE":
        return
    room.defense_ends_at = None
    room.approval_votes = {}
    _reset_ready(room.players)
    room.phase = "APPROVAL_VOTE"


def submit_approval_vote(room: Room, player_id: str, choice: str) -> None:
    if room.phase != "APPROVAL_VOTE":
        raise GameError("현재 찬반 투표 단계가 아닙니다.")
    voter = get_player(room, player_id)
    if not voter.alive:
        raise GameError("탈락한 플레이어는 투표할 수 없습니다.")
    if voter.id == room.accused_player_id:
        raise GameError("최후의 반론 대상자는 찬반 투표에 참여할 수 없습니다.")
    if choice not in ("approve", "oppose"):
        raise GameError("찬성 또는 반대를 선택해 주세요.")

    room.approval_votes[voter.id] = choice
    voter.ready = True

    eligible = [p for p in _alive_players(room) if p.id != room.accused_player_id]
    if eligible and all(p.ready for p in eligible):
        _resolve_approval_votes(room)


def _resolve_approval_votes(room: Room) -> None:
    assert room.accused_player_id is not None
    accused = get_player(room, room.accused_player_id)
    approve_count = sum(1 for v in room.approval_votes.values() if v == "approve")
    oppose_count = sum(1 for v in room.approval_votes.values() if v == "oppose")

    prior_tallies = room.last_vote_summary.get("tallies", []) if room.last_vote_summary else []
    prior_skip = room.last_vote_summary.get("skipCount", 0) if room.last_vote_summary else 0

    if approve_count > oppose_count:
        accused.alive = False
        room.last_vote_summary = {
            "isTie": False,
            "eliminatedId": accused.id,
            "eliminatedNickname": accused.nickname,
            "skipCount": prior_skip,
            "approval": {"approve": approve_count, "oppose": oppose_count, "eliminated": True},
            "message": f"찬성({approve_count}표)이 반대({oppose_count}표)보다 많아 {accused.nickname}님이 탈락했습니다.",
            "tallies": prior_tallies,
        }
    else:
        room.last_vote_summary = {
            "isTie": True,
            "eliminatedId": None,
            "eliminatedNickname": None,
            "skipCount": prior_skip,
            "approval": {"approve": approve_count, "oppose": oppose_count, "eliminated": False},
            "message": f"찬성 {approve_count}표 · 반대 {oppose_count}표로 {accused.nickname}님은 탈락하지 않았습니다.",
            "tallies": prior_tallies,
        }

    room.approval_votes = {}
    room.accused_player_id = None
    room.defense_ends_at = None
    _reset_ready(room.players)

    if _apply_win_condition(room):
        return
    room.phase = "VOTE_RESULT"


def confirm_vote_result(room: Room, player_id: str) -> None:
    if room.phase != "VOTE_RESULT":
        raise GameError("현재 투표 결과 확인 단계가 아닙니다.")
    player = get_player(room, player_id)
    if not player.alive:
        raise GameError("탈락한 플레이어는 행동할 수 없습니다.")

    player.ready = not player.ready
    alive = _alive_players(room)
    if alive and all(p.ready for p in alive):
        _reset_ready(room.players)
        _enter_night(room)


def _enter_night(room: Room) -> None:
    room.night_actions = NightActions()
    room.night_notice_by_role = {}
    room.private_morning_notices = {}
    room.accused_player_id = None
    room.defense_ends_at = None
    room.approval_votes = {}
    _reset_ready(room.players)
    room.phase = "NIGHT"
    _maybe_finish_night(room)


def _set_shared_ready_resetting_target(
    room: Room,
    role: str,
    target_attr: str,
    selector_attr: str,
    actor: Player,
    target: Player,
) -> None:
    """Update a shared team night target and reset ready flags if the target changed."""
    actions = room.night_actions
    if getattr(actions, target_attr) != target.id:
        had_ready = any(p.alive and p.role == role and p.ready for p in room.players)
        setattr(actions, target_attr, target.id)
        setattr(actions, selector_attr, actor.nickname)
        _reset_ready(p for p in room.players if p.role == role)
        if had_ready:
            room.night_notice_by_role[role] = (
                f"{actor.nickname}님이 대상을 {target.nickname}님으로 변경해 준비 완료가 초기화되었습니다."
            )
        else:
            room.night_notice_by_role.pop(role, None)


def select_night_target(room: Room, player_id: str, target_id: str) -> None:
    if room.phase != "NIGHT":
        raise GameError("밤에만 대상을 선택할 수 있습니다.")
    actor = get_player(room, player_id)
    if not actor.alive:
        raise GameError("탈락한 플레이어는 능력을 사용할 수 없습니다.")
    if actor.role not in ABILITY_ROLES:
        raise GameError("밤에 대상을 선택할 수 없는 직업입니다.")

    target = get_player(room, target_id)
    if not target.alive:
        raise GameError("생존한 플레이어만 선택할 수 있습니다.")

    actions = room.night_actions
    if actor.role == "mafia":
        _set_shared_ready_resetting_target(
            room, "mafia", "mafia_target", "mafia_selector_name", actor, target
        )
    elif actor.role == "doctor":
        _set_shared_ready_resetting_target(
            room, "doctor", "doctor_target", "doctor_selector_name", actor, target
        )
    elif actor.role == "detective":
        _set_shared_ready_resetting_target(
            room, "detective", "detective_target", "detective_selector_name", actor, target
        )
    elif actor.role == "police":
        if actions.police_investigated:
            raise GameError("이번 밤에는 이미 조사를 완료했습니다.")
        actions.police_target = target.id
        actions.police_selector_name = actor.nickname


def investigate_police(room: Room, player_id: str) -> None:
    if room.phase != "NIGHT":
        raise GameError("밤에만 조사할 수 있습니다.")
    actor = get_player(room, player_id)
    if not actor.alive or actor.role != "police":
        raise GameError("생존한 경찰만 조사할 수 있습니다.")

    actions = room.night_actions
    if actions.police_investigated:
        raise GameError("이번 밤에는 이미 조사를 완료했습니다.")
    if not actions.police_target:
        raise GameError("먼저 조사할 플레이어를 선택해 주세요.")

    target = get_player(room, actions.police_target)
    is_mafia = target.role == "mafia"
    result = {
        "targetId": target.id,
        "targetNickname": target.nickname,
        "isMafia": is_mafia,
        "status": "success" if is_mafia else "fail",
        "headline": "조사 성공" if is_mafia else "조사 실패",
        "message": (
            f"{target.nickname}님은 마피아입니다."
            if is_mafia
            else f"{target.nickname}님은 마피아가 아닙니다."
        ),
    }
    actions.police_investigated = True
    actions.police_result = result
    room.ability_logs["police"].append(
        {
            "day": room.day,
            "targetId": target.id,
            "targetNickname": target.nickname,
            "status": result["status"],
            "headline": result["headline"],
            "message": result["message"],
            "summary": f"{target.nickname}님 · {result['headline']} ({'마피아' if is_mafia else '마피아 아님'})",
        }
    )


def toggle_night_ready(room: Room, player_id: str) -> None:
    if room.phase != "NIGHT":
        raise GameError("현재 밤 단계가 아닙니다.")
    player = get_player(room, player_id)
    if not player.alive:
        raise GameError("탈락한 플레이어는 행동할 수 없습니다.")
    if player.role in PASSIVE_ROLES:
        raise GameError("밤에 준비 완료를 누르지 않는 직업입니다.")

    actions = room.night_actions
    if not player.ready:
        if player.role == "mafia" and not actions.mafia_target:
            raise GameError("먼저 제거할 플레이어를 선택해 주세요.")
        if player.role == "doctor" and not actions.doctor_target:
            raise GameError("먼저 살릴 플레이어를 선택해 주세요.")
        if player.role == "detective" and not actions.detective_target:
            raise GameError("먼저 조사할 플레이어를 선택해 주세요.")
        if player.role == "police" and not actions.police_investigated:
            raise GameError("먼저 대상 선택 후 '조사' 버튼을 눌러 주세요.")

    player.ready = not player.ready
    _maybe_finish_night(room)


def _resolve_detective_ability(room: Room) -> None:
    """Resolve Detective investigation once all required night roles are ready."""
    actions = room.night_actions
    alive_detectives = [p for p in room.players if p.alive and p.role == "detective"]
    if not alive_detectives or not actions.detective_target:
        return

    det_target = get_player(room, actions.detective_target)
    used_on_id: str | None = None
    if det_target.role == "mafia":
        used_on_id = actions.mafia_target
    elif det_target.role == "doctor":
        used_on_id = actions.doctor_target
    elif det_target.role == "police":
        used_on_id = actions.police_target
    elif det_target.role == "detective":
        used_on_id = actions.detective_target

    used_on_player = get_player(room, used_on_id) if used_on_id else None
    is_no_ability = used_on_player is None

    room.ability_logs["detective"].append(
        {
            "day": room.day,
            "targetId": det_target.id,
            "targetNickname": det_target.nickname,
            "usedOnId": used_on_player.id if used_on_player else None,
            "usedOnNickname": used_on_player.nickname if used_on_player else None,
            "isNoAbility": is_no_ability,
        }
    )

    for det_p in alive_detectives:
        if is_no_ability or (used_on_player and used_on_player.id == det_p.id):
            msg = f"{det_target.nickname}님은 지난 밤 {det_p.nickname}님(나)에게 능력을 사용했습니다."
        else:
            assert used_on_player is not None
            msg = f"{det_target.nickname}님은 지난 밤 {used_on_player.nickname}님에게 능력을 사용했습니다."
        room.private_morning_notices[det_p.id] = {
            "type": "detective_result",
            "headline": "탐정 조사 결과",
            "message": msg,
        }


def _maybe_finish_night(room: Room) -> None:
    if room.phase != "NIGHT":
        return
    required = [p for p in room.players if p.alive and p.role not in PASSIVE_ROLES]
    if required and not all(p.ready for p in required):
        return

    actions = room.night_actions
    mafia_target_id = actions.mafia_target
    doctor_target_id = actions.doctor_target

    room.private_morning_notices = {}
    _resolve_detective_ability(room)

    if mafia_target_id:
        m_target = get_player(room, mafia_target_id)
        room.ability_logs["mafia"].append(
            {
                "day": room.day,
                "targetId": m_target.id,
                "targetNickname": m_target.nickname,
                "summary": f"{m_target.nickname}님 선택 (공격)",
            }
        )
    if doctor_target_id:
        d_target = get_player(room, doctor_target_id)
        room.ability_logs["doctor"].append(
            {
                "day": room.day,
                "targetId": d_target.id,
                "targetNickname": d_target.nickname,
                "summary": f"{d_target.nickname}님 선택 (치료)",
            }
        )

    if mafia_target_id and mafia_target_id != doctor_target_id:
        victim = get_player(room, mafia_target_id)
        if victim.role == "soldier" and not victim.soldier_shield_used:
            victim.soldier_shield_used = True
            room.last_night_summary = {
                "saved": True,
                "killedId": None,
                "killedNickname": None,
                "message": "이번 밤에는 아무도 죽지 않았습니다.",
            }
            room.private_morning_notices[victim.id] = {
                "type": "soldier_survived",
                "headline": "공격 방어",
                "message": "마피아의 공격이 있었지만 살아남았습니다.",
            }
        else:
            victim.alive = False
            room.last_night_summary = {
                "saved": False,
                "killedId": victim.id,
                "killedNickname": victim.nickname,
                "message": f"{victim.nickname}님이 마피아의 공격으로 탈락했습니다.",
            }
    else:
        room.last_night_summary = {
            "saved": True,
            "killedId": None,
            "killedNickname": None,
            "message": "이번 밤에는 아무도 죽지 않았습니다.",
        }

    room.last_vote_summary = None
    room.night_actions = NightActions()
    room.night_notice_by_role = {}
    _reset_ready(room.players)
    room.day += 1

    if _apply_win_condition(room):
        return
    room.phase = "DAY_DISCUSSION"


def _apply_win_condition(room: Room) -> bool:
    alive_mafia = sum(1 for p in room.players if p.alive and p.role == "mafia")
    alive_citizen_team = sum(
        1 for p in room.players if p.alive and p.role in CITIZEN_TEAM_ROLES
    )
    if alive_mafia == 0:
        room.winner = "citizen"
        room.win_message = "시민의 승리"
        room.phase = "GAME_OVER"
        return True
    if alive_mafia >= alive_citizen_team:
        room.winner = "mafia"
        room.win_message = "마피아의 승리"
        room.phase = "GAME_OVER"
        return True
    return False


def eliminate_disconnected_player(room: Room, actor_id: str, target_id: str) -> None:
    """Allow host to eliminate/remove a permanently disconnected player so the game won't stall."""
    _require_host(room, actor_id)
    target = get_player(room, target_id)
    if target.id == actor_id:
        raise GameError("자기 자신은 연결 종료 처리할 수 없습니다.")
    if target.connected:
        raise GameError("현재 접속 중인 플레이어는 강제 탈락시킬 수 없습니다.")

    if room.phase in ("LOBBY", "GAME_OVER"):
        room.players = [p for p in room.players if p.id != target.id]
        return

    target.alive = False
    target.ready = False
    room.votes.pop(target.id, None)
    room.approval_votes.pop(target.id, None)

    if _apply_win_condition(room):
        return

    if room.phase == "ROLE_REVEAL" and all(p.ready or not p.alive for p in room.players):
        _reset_ready(room.players)
        room.phase = "DAY_DISCUSSION"
        room.day = 1
    elif room.phase == "DAY_DISCUSSION":
        alive = _alive_players(room)
        if alive and all(p.ready for p in alive):
            _reset_ready(room.players)
            room.private_morning_notices = {}
            if room.day == 1:
                _enter_night(room)
            else:
                room.votes = {}
                room.phase = "DAY_VOTE"
    elif room.phase == "DAY_VOTE":
        alive = _alive_players(room)
        if alive and all(p.ready for p in alive):
            _resolve_votes(room)
    elif room.phase == "FINAL_DEFENSE":
        if target.id == room.accused_player_id:
            room.accused_player_id = None
            room.defense_ends_at = None
            room.approval_votes = {}
            _reset_ready(room.players)
            room.last_vote_summary = {
                "isTie": False,
                "eliminatedId": target.id,
                "eliminatedNickname": target.nickname,
                "skipCount": 0,
                "message": f"{target.nickname}님이 연결 종료로 탈락 처리되었습니다.",
                "tallies": room.last_vote_summary.get("tallies", []) if room.last_vote_summary else [],
            }
            room.phase = "VOTE_RESULT"
    elif room.phase == "APPROVAL_VOTE":
        if target.id == room.accused_player_id:
            room.accused_player_id = None
            room.defense_ends_at = None
            room.approval_votes = {}
            _reset_ready(room.players)
            room.last_vote_summary = {
                "isTie": False,
                "eliminatedId": target.id,
                "eliminatedNickname": target.nickname,
                "skipCount": 0,
                "message": f"{target.nickname}님이 연결 종료로 탈락 처리되었습니다.",
                "tallies": room.last_vote_summary.get("tallies", []) if room.last_vote_summary else [],
            }
            room.phase = "VOTE_RESULT"
        else:
            eligible = [p for p in _alive_players(room) if p.id != room.accused_player_id]
            if eligible and all(p.ready for p in eligible):
                _resolve_approval_votes(room)
    elif room.phase == "VOTE_RESULT":
        alive = _alive_players(room)
        if alive and all(p.ready for p in alive):
            _reset_ready(room.players)
            _enter_night(room)
    elif room.phase == "NIGHT":
        _maybe_finish_night(room)


def return_to_lobby(room: Room, actor_id: str) -> None:
    if room.phase != "GAME_OVER":
        raise GameError("게임이 종료된 후에만 대기실로 돌아갈 수 있습니다.")
    _require_host(room, actor_id)

    for player in room.players:
        player.role = None
        player.alive = True
        player.ready = False
        player.soldier_shield_used = False

    room.phase = "LOBBY"
    room.day = 1
    room.votes = {}
    room.approval_votes = {}
    room.accused_player_id = None
    room.defense_ends_at = None
    room.night_actions = NightActions()
    room.ability_logs = {role: [] for role in ABILITY_ROLES}
    room.private_morning_notices = {}
    room.last_night_summary = None
    room.last_vote_summary = None
    room.winner = None
    room.win_message = None
    room.day_chat = []
    room.night_chats = {role: [] for role in SECRET_CHAT_ROLES}
    room.dead_chat = []
    room.night_notice_by_role = {}


def add_chat_message(room: Room, player_id: str, raw_text: str, channel: str, msg_id: str, timestamp: str) -> tuple[str, dict]:
    """Validate and store a chat message. Returns (broadcast_scope, message_dict)."""
    text = (raw_text or "").strip()
    if not text:
        raise GameError("메시지를 입력해 주세요.")
    if len(text) > MAX_CHAT_LENGTH:
        raise GameError(f"메시지는 최대 {MAX_CHAT_LENGTH}자까지 보낼 수 있습니다.")

    sender = get_player(room, player_id)

    if channel == "dead":
        if sender.alive or room.phase in ("LOBBY", "GAME_OVER"):
            raise GameError("탈락한 플레이어만 사망자 채팅을 사용할 수 있습니다.")
        msg = {
            "id": msg_id,
            "channel": "dead",
            "senderId": sender.id,
            "senderNickname": sender.nickname,
            "text": text,
            "timestamp": timestamp,
        }
        room.dead_chat.append(msg)
        return "dead", msg

    if channel == "night":
        if room.phase != "NIGHT":
            raise GameError("밤에만 직업 비밀 채팅을 사용할 수 있습니다.")
        if not sender.alive or not sender.role:
            raise GameError("생존한 플레이어만 직업 비밀 채팅을 사용할 수 있습니다.")
        if sender.role not in SECRET_CHAT_ROLES:
            raise GameError("마피아, 경찰, 의사만 밤 비밀 채팅을 사용할 수 있습니다.")
        msg = {
            "id": msg_id,
            "channel": "night",
            "role": sender.role,
            "senderId": sender.id,
            "senderNickname": sender.nickname,
            "text": text,
            "timestamp": timestamp,
        }
        room.night_chats[sender.role].append(msg)
        return f"role:{sender.role}", msg

    if room.phase == "NIGHT":
        raise GameError("밤에는 전체 채팅을 보낼 수 없습니다.")
    if room.phase not in ("LOBBY", "GAME_OVER") and not sender.alive:
        raise GameError("탈락한 플레이어는 전체 채팅을 보낼 수 없습니다.")
    if room.phase == "FINAL_DEFENSE" and sender.id != room.accused_player_id:
        raise GameError("최후의 반론 시간에는 지목된 플레이어만 발언할 수 있습니다.")

    msg = {
        "id": msg_id,
        "channel": "day",
        "senderId": sender.id,
        "senderNickname": sender.nickname,
        "text": text,
        "timestamp": timestamp,
    }
    room.day_chat.append(msg)
    return "all", msg


def _format_ability_logs_for_viewer(room: Room, viewer: Player) -> list[dict]:
    if room.phase == "LOBBY" or viewer.role not in ABILITY_ROLES:
        return []
    raw_logs = room.ability_logs.get(viewer.role, [])
    if viewer.role != "detective":
        return list(raw_logs)

    formatted: list[dict] = []
    for item in raw_logs:
        if item.get("isNoAbility") or item.get("usedOnId") == viewer.id:
            used_label = f"{viewer.nickname}님(나)"
        else:
            used_label = f"{item['usedOnNickname']}님"
        formatted.append(
            {
                **item,
                "summary": f"{item['targetNickname']}님 조사 → {used_label}에게 사용",
            }
        )
    return formatted


def build_client_state(room: Room, viewer_id: str) -> dict:
    """Build a strictly filtered snapshot of the room state for one specific player."""
    viewer = get_player(room, viewer_id)
    is_lobby = room.phase == "LOBBY"
    is_game_over = room.phase == "GAME_OVER"

    players_payload = []
    for p in room.players:
        visible_note = p.note if (not is_lobby or p.id == viewer.id) else ""

        if is_game_over:
            visible_role = p.role
        elif not is_lobby and viewer.role and (
            p.id == viewer.id or (viewer.role != "citizen" and p.role == viewer.role)
        ):
            visible_role = p.role
        else:
            visible_role = None

        if room.phase == "NIGHT":
            visible_ready = (
                p.ready
                if (viewer.role and (p.id == viewer.id or (viewer.role != "citizen" and p.role == viewer.role)))
                else False
            )
        else:
            visible_ready = p.ready

        players_payload.append(
            {
                "id": p.id,
                "nickname": p.nickname,
                "note": visible_note,
                "role": visible_role,
                "roleLabel": ROLE_LABELS.get(visible_role) if visible_role else None,
                "alive": p.alive,
                "connected": p.connected,
                "ready": visible_ready,
                "isHost": p.id == room.host_id,
                "isMe": p.id == viewer.id,
            }
        )

    same_role_teammates: list[dict] = []
    if not is_lobby and viewer.role:
        if viewer.role == "citizen":
            same_role_teammates = [
                {"id": viewer.id, "nickname": viewer.nickname, "alive": viewer.alive, "isMe": True}
            ]
        else:
            same_role_teammates = [
                {"id": p.id, "nickname": p.nickname, "alive": p.alive, "isMe": p.id == viewer.id}
                for p in room.players
                if p.role == viewer.role
            ]

    night_state = None
    if room.phase == "NIGHT" and viewer.alive and viewer.role:
        actions = room.night_actions
        if viewer.role == "mafia":
            night_state = {
                "role": "mafia",
                "targetId": actions.mafia_target,
                "selectorName": actions.mafia_selector_name,
                "notice": room.night_notice_by_role.get("mafia"),
            }
        elif viewer.role == "doctor":
            night_state = {
                "role": "doctor",
                "targetId": actions.doctor_target,
                "selectorName": actions.doctor_selector_name,
                "notice": room.night_notice_by_role.get("doctor"),
            }
        elif viewer.role == "detective":
            night_state = {
                "role": "detective",
                "targetId": actions.detective_target,
                "selectorName": actions.detective_selector_name,
                "notice": room.night_notice_by_role.get("detective"),
                "inProgress": viewer.ready,
            }
        elif viewer.role == "police":
            night_state = {
                "role": "police",
                "targetId": actions.police_target,
                "selectorName": actions.police_selector_name,
                "investigated": actions.police_investigated,
                "result": actions.police_result,
                "history": room.ability_logs.get("police", []),
            }
        else:
            night_state = {"role": viewer.role}

    accused_payload = None
    if room.accused_player_id:
        try:
            accused_p = get_player(room, room.accused_player_id)
            accused_payload = {
                "id": accused_p.id,
                "nickname": accused_p.nickname,
                "note": accused_p.note,
            }
        except GameError:
            accused_payload = None

    defense_remaining_ms = 0
    if room.phase == "FINAL_DEFENSE" and room.defense_ends_at is not None:
        defense_remaining_ms = max(0, int((room.defense_ends_at - time.monotonic()) * 1000))

    role_ok, role_err = validate_role_config(room)

    return {
        "code": room.code,
        "phase": room.phase,
        "day": room.day,
        "hostId": room.host_id,
        "roleConfig": dict(room.role_config),
        "roleValidation": {"valid": role_ok, "error": role_err},
        "recommendedConfig": recommend_role_config(len(room.players)),
        "me": {
            "id": viewer.id,
            "nickname": viewer.nickname,
            "note": viewer.note,
            "role": viewer.role if not is_lobby else None,
            "roleLabel": ROLE_LABELS.get(viewer.role) if (not is_lobby and viewer.role) else None,
            "roleDescription": ROLE_DESCRIPTIONS.get(viewer.role) if (not is_lobby and viewer.role) else None,
            "alive": viewer.alive,
            "ready": viewer.ready,
            "isHost": viewer.id == room.host_id,
            "myVote": room.votes.get(viewer.id) if room.phase == "DAY_VOTE" else None,
            "myApprovalVote": room.approval_votes.get(viewer.id) if room.phase == "APPROVAL_VOTE" else None,
            "soldierShieldUsed": viewer.soldier_shield_used if (not is_lobby and viewer.role == "soldier") else False,
        },
        "sameRoleTeammates": same_role_teammates,
        "abilityLogs": _format_ability_logs_for_viewer(room, viewer),
        "privateMorningNotice": (
            room.private_morning_notices.get(viewer.id)
            if room.phase in ("DAY_DISCUSSION", "GAME_OVER")
            else None
        ),
        "accusedPlayer": accused_payload,
        "defenseRemainingMs": defense_remaining_ms,
        "players": players_payload,
        "nightState": night_state,
        "lastNightSummary": room.last_night_summary,
        "lastVoteSummary": room.last_vote_summary,
        "winner": room.winner,
        "winMessage": room.win_message,
        "chats": {
            "day": room.day_chat,
            "night": (
                room.night_chats.get(viewer.role, [])
                if (
                    not is_lobby
                    and viewer.role in SECRET_CHAT_ROLES
                    and (viewer.alive or is_game_over)
                )
                else []
            ),
            "dead": room.dead_chat if (not viewer.alive or is_game_over) else [],
        },
    }
