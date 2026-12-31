"""Data models and constants for the Mafia game."""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Literal

RoleType = Literal["mafia", "thief", "doctor", "police", "detective", "soldier", "citizen"]
PhaseType = Literal[
    "LOBBY",
    "ROLE_REVEAL",
    "DAY_DISCUSSION",
    "DAY_VOTE",
    "FINAL_DEFENSE",
    "APPROVAL_VOTE",
    "VOTE_RESULT",
    "NIGHT",
    "GAME_OVER",
]

ROLES: tuple[RoleType, ...] = ("mafia", "thief", "doctor", "police", "detective", "soldier", "citizen")
ABILITY_ROLES: tuple[RoleType, ...] = ("mafia", "thief", "doctor", "police", "detective")
SECRET_CHAT_ROLES: tuple[RoleType, ...] = ("mafia", "doctor", "police")
MUTUAL_VISIBILITY_ROLES: tuple[RoleType, ...] = ("mafia", "doctor", "police")
PASSIVE_ROLES: tuple[RoleType, ...] = ("citizen", "soldier")
MAFIA_TEAM_ROLES: tuple[RoleType, ...] = ("mafia", "thief")
CITIZEN_TEAM_ROLES: tuple[RoleType, ...] = ("doctor", "police", "detective", "soldier", "citizen")
MAX_ROLE_COUNTS: dict[str, int] = {
    "thief": 1,
    "detective": 1,
    "soldier": 1,
}

ROLE_LABELS: dict[str, str] = {
    "mafia": "마피아",
    "thief": "도둑",
    "doctor": "의사",
    "police": "경찰",
    "detective": "탐정",
    "soldier": "군인",
    "citizen": "시민",
}

ROLE_DESCRIPTIONS: dict[str, str] = {
    "mafia": "밤마다 마피아끼리 비밀 대화를 나누고 제거할 플레이어 1명을 선택합니다.",
    "thief": "낮 동안 다른 플레이어 1명을 몰래 선택해 그날 밤 능력을 훔쳐 대신 사용합니다.",
    "doctor": "밤마다 의사끼리 비밀 대화를 나누고 마피아로부터 살릴 플레이어 1명을 선택합니다.",
    "police": "밤마다 경찰끼리 비밀 대화를 나누고 의심되는 플레이어 1명을 조사해 마피아 여부를 확인합니다.",
    "detective": "밤마다 플레이어 1명을 선택해 그날 밤 누구에게 능력을 사용했는지 조사합니다.",
    "soldier": "밤에는 별도 행동 없이 대기하며, 마피아의 공격을 최대 1회 버텨낼 수 있습니다.",
    "citizen": "낮 동안의 대화와 투표를 통해 마피아를 찾아내야 합니다.",
}

MAX_NICKNAME_LENGTH = 16
MAX_NOTE_LENGTH = 40
MAX_CHAT_LENGTH = 300
SKIP_VOTE_ID = "__SKIP__"
FINAL_DEFENSE_SECONDS = 10.0
ROLE_REVEAL_SECONDS = 5.0
VOTE_RESULT_SECONDS = 10.0


@dataclass
class Player:
    id: str
    token: str
    nickname: str
    note: str = ""
    role: RoleType | None = None
    alive: bool = True
    connected: bool = True
    ready: bool = False
    soldier_shield_used: bool = False
    thief_joined_mafia: bool = False
    minigame_best_score: int = 0
    reaction_best_ms: int | None = None
    mic_on: bool = False


@dataclass
class NightActions:
    mafia_target: str | None = None
    mafia_selector_name: str | None = None
    doctor_target: str | None = None
    doctor_selector_name: str | None = None
    police_target: str | None = None
    police_selector_name: str | None = None
    police_investigated: bool = False
    police_result: dict | None = None
    detective_target: str | None = None
    detective_selector_name: str | None = None
    thief_actor_id: str | None = None
    stolen_from_id: str | None = None
    stolen_role: str | None = None
    thief_steal_failed: bool = False
    thief_became_mafia: bool = False
    thief_action_target: str | None = None
    thief_police_investigated: bool = False
    thief_police_result: dict | None = None


@dataclass
class Room:
    code: str
    host_id: str
    phase: PhaseType = "LOBBY"
    day: int = 1
    role_config: dict[str, int] = field(
        default_factory=lambda: {
            "mafia": 1,
            "thief": 0,
            "doctor": 1,
            "police": 1,
            "detective": 0,
            "soldier": 0,
            "citizen": 2,
        }
    )
    players: list[Player] = field(default_factory=list)
    votes: dict[str, str] = field(default_factory=dict)
    approval_votes: dict[str, str] = field(default_factory=dict)
    accused_player_id: str | None = None
    defense_duration_seconds: float = FINAL_DEFENSE_SECONDS
    defense_ends_at: float | None = None
    role_reveal_duration_seconds: float = ROLE_REVEAL_SECONDS
    role_reveal_ends_at: float | None = None
    vote_result_duration_seconds: float = VOTE_RESULT_SECONDS
    vote_result_ends_at: float | None = None
    thief_steal_target_id: str | None = None
    thief_steal_actor_id: str | None = None
    night_actions: NightActions = field(default_factory=NightActions)
    ability_logs: dict[str, list[dict]] = field(
        default_factory=lambda: {role: [] for role in ABILITY_ROLES}
    )
    private_morning_notices: dict[str, dict] = field(default_factory=dict)
    last_night_summary: dict | None = None
    last_vote_summary: dict | None = None
    winner: Literal["mafia", "citizen"] | None = None
    win_message: str | None = None
    day_chat: list[dict] = field(default_factory=list)
    night_chats: dict[str, list[dict]] = field(
        default_factory=lambda: {role: [] for role in SECRET_CHAT_ROLES}
    )
    dead_chat: list[dict] = field(default_factory=list)
    night_notice_by_role: dict[str, str] = field(default_factory=dict)
