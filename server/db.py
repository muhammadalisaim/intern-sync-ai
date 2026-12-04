import hashlib
import hmac
import json
import os
import secrets
import sqlite3
from pathlib import Path
from typing import Any, Dict, List, Optional

from constants import AVATAR_COLORS, SECTION_COLORS

SERVER_DIR = Path(__file__).resolve().parent
DATA_DIR = SERVER_DIR / "data"
DB_PATH = DATA_DIR / "internsync.db"
ENV_PATH = SERVER_DIR / ".env"

DATA_DIR.mkdir(parents=True, exist_ok=True)


def _load_local_env() -> None:
    if not ENV_PATH.exists():
        return
    for raw_line in ENV_PATH.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, val = line.split("=", 1)
        key = key.strip()
        val = val.strip().strip('"').strip("'")
        if key and key not in os.environ:
            os.environ[key] = val


_load_local_env()

ADMIN_DEFAULT_EMAIL = os.environ.get("ADMIN_EMAIL", "admin@example.com").strip().lower()
ADMIN_DEFAULT_PASSWORD = os.environ.get("ADMIN_PASSWORD", "ChangeMe@123")
DEMO_INTERN_PASSWORD = os.environ.get("DEMO_INTERN_PASSWORD", "Intern@123")


def get_conn() -> sqlite3.Connection:
    conn = sqlite3.connect(DB_PATH, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    conn.execute("PRAGMA journal_mode = WAL;")
    return conn


def hash_password(password: str) -> str:
    salt = secrets.token_hex(16)
    derived = hashlib.scrypt(
        str(password).encode("utf-8"),
        salt=salt.encode("utf-8"),
        n=16384,
        r=8,
        p=1,
        dklen=64,
    ).hex()
    return f"{salt}:{derived}"


def verify_password(password: str, stored_hash: str) -> bool:
    if not stored_hash or ":" not in stored_hash:
        return False
    salt, key_hex = stored_hash.split(":", 1)
    try:
        derived = hashlib.scrypt(
            str(password).encode("utf-8"),
            salt=salt.encode("utf-8"),
            n=16384,
            r=8,
            p=1,
            dklen=64,
        )
        key_bytes = bytes.fromhex(key_hex)
    except ValueError:
        return False
    if len(derived) != len(key_bytes):
        return False
    return hmac.compare_digest(derived, key_bytes)


def generate_session_token() -> str:
    return secrets.token_hex(32)


def _safe_json_loads(raw: Any, fallback: Any) -> Any:
    try:
        return json.loads(raw) if isinstance(raw, str) else fallback
    except Exception:
        return fallback


def init_schema() -> None:
    with get_conn() as conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS admins (
              id INTEGER PRIMARY KEY AUTOINCREMENT,
              name TEXT NOT NULL DEFAULT 'Admin Lead',
              email TEXT NOT NULL UNIQUE,
              password_hash TEXT NOT NULL,
              created_at TEXT NOT NULL DEFAULT (datetime('now'))
            );

            CREATE TABLE IF NOT EXISTS interns (
              id INTEGER PRIMARY KEY AUTOINCREMENT,
              name TEXT NOT NULL,
              email TEXT NOT NULL UNIQUE,
              password_hash TEXT NOT NULL DEFAULT '',
              department TEXT NOT NULL DEFAULT 'Engineering',
              skills TEXT NOT NULL DEFAULT '[]',
              max_hours INTEGER NOT NULL DEFAULT 18,
              notes TEXT NOT NULL DEFAULT '',
              avatar_color TEXT NOT NULL DEFAULT '#4f46e5',
              created_at TEXT NOT NULL DEFAULT (datetime('now'))
            );

            CREATE TABLE IF NOT EXISTS sessions (
              token TEXT PRIMARY KEY,
              role TEXT NOT NULL,
              user_id INTEGER NOT NULL,
              name TEXT NOT NULL,
              email TEXT NOT NULL,
              expires_at TEXT NOT NULL DEFAULT (datetime('now', '+24 hours')),
              created_at TEXT NOT NULL DEFAULT (datetime('now'))
            );

            CREATE TABLE IF NOT EXISTS availability (
              id INTEGER PRIMARY KEY AUTOINCREMENT,
              intern_id INTEGER NOT NULL,
              day TEXT NOT NULL,
              slot TEXT NOT NULL,
              note TEXT NOT NULL DEFAULT '',
              FOREIGN KEY (intern_id) REFERENCES interns(id) ON DELETE CASCADE,
              UNIQUE (intern_id, day, slot)
            );

            CREATE TABLE IF NOT EXISTS sections (
              id INTEGER PRIMARY KEY AUTOINCREMENT,
              name TEXT NOT NULL,
              lead_name TEXT NOT NULL DEFAULT 'Team Lead',
              location TEXT NOT NULL DEFAULT 'Main Office / Remote',
              description TEXT NOT NULL DEFAULT '',
              color TEXT NOT NULL DEFAULT '#4f46e5',
              created_at TEXT NOT NULL DEFAULT (datetime('now'))
            );

            CREATE TABLE IF NOT EXISTS tasks (
              id INTEGER PRIMARY KEY AUTOINCREMENT,
              section_id INTEGER NOT NULL,
              title TEXT NOT NULL,
              description TEXT NOT NULL DEFAULT '',
              day TEXT NOT NULL DEFAULT 'Flexible',
              slot TEXT NOT NULL DEFAULT 'flexible',
              custom_time TEXT NOT NULL DEFAULT '',
              estimated_hours INTEGER NOT NULL DEFAULT 3,
              interns_needed INTEGER NOT NULL DEFAULT 1,
              required_skills TEXT NOT NULL DEFAULT '[]',
              priority TEXT NOT NULL DEFAULT 'medium',
              created_at TEXT NOT NULL DEFAULT (datetime('now')),
              FOREIGN KEY (section_id) REFERENCES sections(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS assignments (
              id INTEGER PRIMARY KEY AUTOINCREMENT,
              task_id INTEGER NOT NULL,
              intern_id INTEGER NOT NULL,
              assigned_day TEXT NOT NULL,
              assigned_slot TEXT NOT NULL,
              match_score INTEGER NOT NULL DEFAULT 0,
              ai_reason TEXT NOT NULL DEFAULT '',
              assigned_by TEXT NOT NULL DEFAULT 'ai-engine',
              locked INTEGER NOT NULL DEFAULT 0,
              status TEXT NOT NULL DEFAULT 'pending',
              created_at TEXT NOT NULL DEFAULT (datetime('now')),
              FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE,
              FOREIGN KEY (intern_id) REFERENCES interns(id) ON DELETE CASCADE,
              UNIQUE (task_id, intern_id)
            );
            """
        )

        # Safe column migrations for existing DBs
        intern_cols = {r["name"] for r in conn.execute("PRAGMA table_info(interns)").fetchall()}
        if "password_hash" not in intern_cols:
            conn.execute("ALTER TABLE interns ADD COLUMN password_hash TEXT NOT NULL DEFAULT '';")

        task_cols = {r["name"] for r in conn.execute("PRAGMA table_info(tasks)").fetchall()}
        if "custom_time" not in task_cols:
            conn.execute("ALTER TABLE tasks ADD COLUMN custom_time TEXT NOT NULL DEFAULT '';")

        session_cols = {r["name"] for r in conn.execute("PRAGMA table_info(sessions)").fetchall()}
        if "expires_at" not in session_cols:
            conn.execute("ALTER TABLE sessions ADD COLUMN expires_at TEXT NOT NULL DEFAULT '';")
            conn.execute(
                "UPDATE sessions SET expires_at = datetime('now', '+24 hours') WHERE expires_at = '';"
            )

        # Backfill missing intern password hashes
        missing = conn.execute(
            "SELECT id FROM interns WHERE password_hash = '' OR password_hash IS NULL"
        ).fetchall()
        if missing:
            default_hash = hash_password(DEMO_INTERN_PASSWORD)
            for row in missing:
                conn.execute(
                    "UPDATE interns SET password_hash = ? WHERE id = ?",
                    (default_hash, row["id"]),
                )

        # Ensure Admin account exists with configured credentials
        existing_admin = conn.execute(
            "SELECT id FROM admins WHERE lower(email) = lower(?)",
            (ADMIN_DEFAULT_EMAIL,),
        ).fetchone()
        if not existing_admin:
            conn.execute(
                "INSERT INTO admins (name, email, password_hash) VALUES (?, ?, ?)",
                (
                    "Admin Lead",
                    ADMIN_DEFAULT_EMAIL.lower(),
                    hash_password(ADMIN_DEFAULT_PASSWORD),
                ),
            )
        conn.commit()


def seed_demo_data() -> None:
    default_hash = hash_password(DEMO_INTERN_PASSWORD)
    interns = [
        {
            "name": "Aisha Khan",
            "email": "aisha.khan@internsync.dev",
            "department": "Frontend Engineering",
            "skills": ["React", "TypeScript", "UI/UX Design", "JavaScript"],
            "max_hours": 18,
            "notes": "Strong with React components and responsive layouts.",
            "color": AVATAR_COLORS[0],
            "slots": [
                ("Monday", "morning"),
                ("Monday", "afternoon"),
                ("Tuesday", "morning"),
                ("Wednesday", "morning"),
                ("Wednesday", "afternoon"),
                ("Thursday", "morning"),
                ("Friday", "morning"),
            ],
        },
        {
            "name": "Bilal Ahmed",
            "email": "bilal.ahmed@internsync.dev",
            "department": "Backend Engineering",
            "skills": ["Node.js", "Python", "SQL", "DevOps"],
            "max_hours": 21,
            "notes": "Enjoys API design, database schemas, and automation scripts.",
            "color": AVATAR_COLORS[1],
            "slots": [
                ("Monday", "morning"),
                ("Monday", "afternoon"),
                ("Tuesday", "afternoon"),
                ("Tuesday", "late_afternoon"),
                ("Wednesday", "afternoon"),
                ("Thursday", "morning"),
                ("Thursday", "afternoon"),
                ("Friday", "afternoon"),
            ],
        },
        {
            "name": "Sara Malik",
            "email": "sara.malik@internsync.dev",
            "department": "Product Design",
            "skills": ["UI/UX Design", "Figma", "Research", "Content Writing"],
            "max_hours": 15,
            "notes": "Focuses on user interviews, wireframes, and design QA.",
            "color": AVATAR_COLORS[4],
            "slots": [
                ("Monday", "afternoon"),
                ("Tuesday", "morning"),
                ("Tuesday", "afternoon"),
                ("Wednesday", "morning"),
                ("Thursday", "afternoon"),
                ("Friday", "morning"),
            ],
        },
        {
            "name": "Omar Farooq",
            "email": "omar.farooq@internsync.dev",
            "department": "Quality Assurance",
            "skills": ["QA Testing", "JavaScript", "Python", "Research"],
            "max_hours": 18,
            "notes": "Detail-oriented in regression testing and bug reproduction.",
            "color": AVATAR_COLORS[2],
            "slots": [
                ("Monday", "late_afternoon"),
                ("Tuesday", "morning"),
                ("Tuesday", "late_afternoon"),
                ("Wednesday", "afternoon"),
                ("Wednesday", "late_afternoon"),
                ("Thursday", "afternoon"),
                ("Thursday", "late_afternoon"),
                ("Friday", "morning"),
            ],
        },
        {
            "name": "Hina Tariq",
            "email": "hina.tariq@internsync.dev",
            "department": "Data & Analytics",
            "skills": ["Python", "SQL", "Data Analysis", "Research"],
            "max_hours": 15,
            "notes": "Builds KPI dashboards and cleans experiment datasets.",
            "color": AVATAR_COLORS[5],
            "slots": [
                ("Monday", "morning"),
                ("Tuesday", "afternoon"),
                ("Wednesday", "morning"),
                ("Wednesday", "afternoon"),
                ("Thursday", "morning"),
                ("Friday", "afternoon"),
            ],
        },
        {
            "name": "Zainab Raza",
            "email": "zainab.raza@internsync.dev",
            "department": "Growth & Frontend",
            "skills": ["React", "JavaScript", "Marketing", "Content Writing", "Figma"],
            "max_hours": 15,
            "notes": "Bridges landing page builds with campaign copy and analytics.",
            "color": AVATAR_COLORS[3],
            "slots": [
                ("Monday", "afternoon"),
                ("Monday", "late_afternoon"),
                ("Tuesday", "morning"),
                ("Wednesday", "late_afternoon"),
                ("Thursday", "morning"),
                ("Friday", "morning"),
                ("Friday", "afternoon"),
            ],
        },
    ]

    sections = [
        (
            "Web Platform & UI",
            "Nadia Siddiqui",
            "Floor 3 • Lab A / Slack #web-ui",
            "Customer-facing React dashboard components, landing pages, and design handoffs.",
            SECTION_COLORS[0],
        ),
        (
            "API & Data Pipeline",
            "Kamran Javed",
            "Floor 3 • Backend Pod",
            "REST endpoints, SQL reporting pipelines, and weekly data quality audits.",
            SECTION_COLORS[1],
        ),
        (
            "Release QA & Testing",
            "Usman Ali",
            "QA Bench / Remote",
            "Pre-release smoke tests, bug triage, and automated regression checks.",
            SECTION_COLORS[2],
        ),
        (
            "UX Research & Growth",
            "Mehwish Noor",
            "Design Studio",
            "Usability testing, onboarding copy improvements, and user feedback synthesis.",
            SECTION_COLORS[3],
        ),
    ]

    with get_conn() as conn:
        for intern in interns:
            cur = conn.execute(
                """
                INSERT INTO interns (name, email, password_hash, department, skills, max_hours, notes, avatar_color)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    intern["name"],
                    intern["email"],
                    default_hash,
                    intern["department"],
                    json.dumps(intern["skills"]),
                    intern["max_hours"],
                    intern["notes"],
                    intern["color"],
                ),
            )
            intern_id = cur.lastrowid
            for day, slot in intern["slots"]:
                conn.execute(
                    "INSERT OR IGNORE INTO availability (intern_id, day, slot, note) VALUES (?, ?, ?, '')",
                    (intern_id, day, slot),
                )

        section_ids = []
        for s in sections:
            cur = conn.execute(
                "INSERT INTO sections (name, lead_name, location, description, color) VALUES (?, ?, ?, ?, ?)",
                s,
            )
            section_ids.append(cur.lastrowid)

        tasks = [
            (
                section_ids[0],
                "Build Interactive Filter Bar & Empty States",
                "Implement responsive filter chips and clean loading skeletons for the customer analytics view.",
                "Monday",
                "morning",
                "",
                3,
                1,
                json.dumps(["React", "TypeScript"]),
                "critical",
            ),
            (
                section_ids[0],
                "Campaign Landing Page Refresh",
                "Update hero banner, mobile breakpoints, and copy blocks from latest Figma specs.",
                "Tuesday",
                "morning",
                "",
                3,
                2,
                json.dumps(["React", "Figma", "JavaScript"]),
                "high",
            ),
            (
                section_ids[1],
                "Optimize Weekly Reporting SQL Queries",
                "Audit slow aggregation queries and validate row counts against raw event tables.",
                "Monday",
                "morning",
                "",
                3,
                1,
                json.dumps(["SQL", "Data Analysis", "Python"]),
                "critical",
            ),
            (
                section_ids[1],
                "Webhook Retry Worker & Logging",
                "Add exponential backoff and structured JSON error logs to webhook delivery service.",
                "Tuesday",
                "afternoon",
                "",
                3,
                1,
                json.dumps(["Node.js", "SQL"]),
                "high",
            ),
            (
                section_ids[2],
                "Sprint 14 Pre-Release Regression Pass",
                "Execute checkout, onboarding, and role-permission test checklist across desktop & mobile.",
                "Wednesday",
                "afternoon",
                "",
                3,
                2,
                json.dumps(["QA Testing", "JavaScript"]),
                "high",
            ),
            (
                section_ids[2],
                "Bug Triage & Repro Scripts",
                "Verify open customer bug reports and write minimal reproduction steps for engineering.",
                "Thursday",
                "late_afternoon",
                "",
                3,
                1,
                json.dumps(["QA Testing", "Python"]),
                "medium",
            ),
            (
                section_ids[3],
                "Onboarding Usability Interview Synthesis",
                "Review 8 recorded user sessions and group friction points in Figma affinity board.",
                "Wednesday",
                "morning",
                "",
                3,
                1,
                json.dumps(["UI/UX Design", "Figma", "Research"]),
                "high",
            ),
            (
                section_ids[3],
                "Release Notes & Product FAQ Draft",
                "Draft clear customer-facing release highlights and help center snippets.",
                "Flexible",
                "flexible",
                "",
                3,
                1,
                json.dumps(["Content Writing", "Marketing"]),
                "medium",
            ),
        ]

        conn.executemany(
            """
            INSERT INTO tasks (section_id, title, description, day, slot, custom_time, estimated_hours, interns_needed, required_skills, priority)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            tasks,
        )
        conn.commit()


def reset_demo_data() -> None:
    with get_conn() as conn:
        conn.executescript(
            """
            DELETE FROM assignments;
            DELETE FROM tasks;
            DELETE FROM sections;
            DELETE FROM availability;
            DELETE FROM interns;
            DELETE FROM sessions WHERE role = 'intern';
            """
        )
        conn.commit()
    seed_demo_data()


def ensure_initialized() -> None:
    init_schema()
    with get_conn() as conn:
        intern_count = conn.execute("SELECT COUNT(*) AS c FROM interns").fetchone()["c"]
        section_count = conn.execute("SELECT COUNT(*) AS c FROM sections").fetchone()["c"]
    if intern_count == 0 and section_count == 0:
        seed_demo_data()


def get_full_state() -> Dict[str, Any]:
    with get_conn() as conn:
        intern_rows = conn.execute(
            "SELECT id, name, email, department, skills, max_hours, notes, avatar_color, created_at FROM interns ORDER BY name ASC"
        ).fetchall()
        avail_rows = conn.execute("SELECT * FROM availability").fetchall()
        section_rows = conn.execute("SELECT * FROM sections ORDER BY id ASC").fetchall()
        task_rows = conn.execute("SELECT * FROM tasks ORDER BY id ASC").fetchall()
        assignment_rows = conn.execute("SELECT * FROM assignments ORDER BY id ASC").fetchall()

    avail_by_intern: Dict[int, List[Dict[str, Any]]] = {}
    for r in avail_rows:
        avail_by_intern.setdefault(r["intern_id"], []).append(
            {"id": r["id"], "day": r["day"], "slot": r["slot"], "note": r["note"]}
        )

    task_hours = {t["id"]: t["estimated_hours"] for t in task_rows}
    assigned_hours_by_intern: Dict[int, int] = {}
    for a in assignment_rows:
        hrs = task_hours.get(a["task_id"], 3)
        assigned_hours_by_intern[a["intern_id"]] = assigned_hours_by_intern.get(a["intern_id"], 0) + hrs

    interns = [
        {
            **dict(r),
            "skills": _safe_json_loads(r["skills"], []),
            "availability": avail_by_intern.get(r["id"], []),
            "assigned_hours": assigned_hours_by_intern.get(r["id"], 0),
        }
        for r in intern_rows
    ]

    sections = [dict(s) for s in section_rows]
    tasks = [
        {**dict(t), "required_skills": _safe_json_loads(t["required_skills"], [])}
        for t in task_rows
    ]
    assignments = [{**dict(a), "locked": bool(a["locked"])} for a in assignment_rows]

    total_slots_needed = sum(t.get("interns_needed", 1) or 1 for t in tasks)
    total_assigned = len(assignments)
    avg_match = (
        round(sum(a.get("match_score", 0) for a in assignments) / total_assigned)
        if total_assigned > 0
        else 0
    )

    return {
        "interns": interns,
        "sections": sections,
        "tasks": tasks,
        "assignments": assignments,
        "stats": {
            "totalInterns": len(interns),
            "totalSections": len(sections),
            "totalTasks": len(tasks),
            "totalSlotsNeeded": total_slots_needed,
            "totalAssignedSlots": total_assigned,
            "unfilledSlots": max(0, total_slots_needed - total_assigned),
            "coveragePercent": round((total_assigned / total_slots_needed) * 100)
            if total_slots_needed > 0
            else 100,
            "totalAvailableSlotHours": len(avail_rows) * 3,
            "avgMatchScore": avg_match,
        },
    }


def get_state_for_user(user: Optional[Dict[str, Any]]) -> Dict[str, Any]:
    full = get_full_state()
    if not user or user.get("role") == "admin":
        return full

    uid = user["user_id"]
    my_intern = [i for i in full["interns"] if i["id"] == uid]
    my_assignments = [a for a in full["assignments"] if a["intern_id"] == uid]
    my_task_ids = {a["task_id"] for a in my_assignments}
    my_tasks = [t for t in full["tasks"] if t["id"] in my_task_ids]
    my_section_ids = {t["section_id"] for t in my_tasks}
    my_sections = [s for s in full["sections"] if s["id"] in my_section_ids]

    return {
        "interns": my_intern,
        "sections": my_sections,
        "tasks": my_tasks,
        "assignments": my_assignments,
        "stats": {
            "totalInterns": 1,
            "totalSections": len(my_sections),
            "totalTasks": len(my_tasks),
            "totalSlotsNeeded": len(my_tasks),
            "totalAssignedSlots": len(my_assignments),
            "unfilledSlots": 0,
            "coveragePercent": 100,
            "totalAvailableSlotHours": len(my_intern[0]["availability"]) * 3 if my_intern else 0,
            "avgMatchScore": 0,
        },
    }
