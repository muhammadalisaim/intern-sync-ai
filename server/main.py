import json
import math
import re
import sqlite3
import time
from pathlib import Path
from typing import Any, Dict, Optional

from fastapi import Depends, FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from ai_assigner import run_ai_assignment
from constants import (
    AVATAR_COLORS,
    DAYS,
    PRIORITIES,
    SECTION_COLORS,
    SLOTS,
    SUGGESTED_SKILLS,
)
from db import (
    ensure_initialized,
    generate_session_token,
    get_conn,
    get_full_state,
    get_state_for_user,
    hash_password,
    reset_demo_data,
    verify_password,
)
from sheets_bridge import schedule_sheet_sync

ensure_initialized()

app = FastAPI(title="InternSync AI API", docs_url=None, redoc_url=None, openapi_url=None)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ================= SECURITY HEADERS MIDDLEWARE =================
@app.middleware("http")
async def security_headers_middleware(request: Request, call_next):
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "no-referrer"
    response.headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()"
    if request.url.path.startswith("/api"):
        response.headers["Cache-Control"] = "no-store"
    return response


# ================= BRUTE-FORCE RATE LIMITER =================
LOGIN_WINDOW_SEC = 15 * 60
MAX_FAILED_ATTEMPTS = 5
_failed_logins: Dict[str, Dict[str, Any]] = {}


def _rate_key(request: Request, email: str) -> str:
    ip = request.client.host if request.client else "local"
    return f"{ip}::{email.strip().lower()}"


def _check_login_limit(request: Request, email: str) -> Optional[int]:
    key = _rate_key(request, email)
    entry = _failed_logins.get(key)
    if not entry:
        return None
    now = time.time()
    if now > entry["reset_at"]:
        _failed_logins.pop(key, None)
        return None
    if entry["count"] >= MAX_FAILED_ATTEMPTS:
        return max(1, math.ceil((entry["reset_at"] - now) / 60))
    return None


def _record_failed_login(request: Request, email: str) -> None:
    key = _rate_key(request, email)
    now = time.time()
    entry = _failed_logins.get(key)
    if not entry or now > entry["reset_at"]:
        _failed_logins[key] = {"count": 1, "reset_at": now + LOGIN_WINDOW_SEC}
    else:
        entry["count"] += 1


def _clear_failed_login(request: Request, email: str) -> None:
    _failed_logins.pop(_rate_key(request, email), None)


def _validate_strong_password(password: str) -> Optional[str]:
    pw = str(password or "")
    if len(pw) < 8:
        return "Password must be at least 8 characters long."
    if not re.search(r"[A-Za-z]", pw) or not re.search(r"[0-9!@#$%^&*()_+\-=\[\]{};':\"\\|,.<>/?]", pw):
        return "Password must include letters and at least one number or symbol."
    return None


def _infer_slot_from_custom_time(custom_time: str) -> str:
    m = re.search(r"(\d{1,2}):(\d{2})", str(custom_time or ""))
    if not m:
        return "flexible"
    hour = int(m.group(1))
    if hour < 12:
        return "morning"
    if hour < 15:
        return "afternoon"
    return "late_afternoon"


def _trigger_sync() -> None:
    schedule_sheet_sync(get_full_state)


def _err(status_code: int, message: str, extra: Optional[Dict[str, Any]] = None) -> JSONResponse:
    body: Dict[str, Any] = {"error": message}
    if extra:
        body.update(extra)
    return JSONResponse(status_code=status_code, content=body)


# ================= AUTH DEPENDENCIES =================
def _get_session_from_request(request: Request) -> Optional[Dict[str, Any]]:
    auth = request.headers.get("authorization", "")
    if not auth.startswith("Bearer "):
        return None
    token = auth[7:].strip()
    if len(token) < 32:
        return None

    with get_conn() as conn:
        row = conn.execute("SELECT * FROM sessions WHERE token = ?", (token,)).fetchone()
        if not row:
            return None
        session = dict(row)
        if session.get("expires_at"):
            expired = conn.execute(
                "SELECT datetime('now') > ? AS is_expired", (session["expires_at"],)
            ).fetchone()["is_expired"]
            if expired:
                conn.execute("DELETE FROM sessions WHERE token = ?", (token,))
                conn.commit()
                return None
        return session


class _AuthError(Exception):
    def __init__(self, status_code: int, message: str):
        self.status_code = status_code
        self.message = message


@app.exception_handler(_AuthError)
async def _auth_exception_handler(_request: Request, exc: _AuthError):
    return JSONResponse(status_code=exc.status_code, content={"error": exc.message})


def require_auth(request: Request) -> Dict[str, Any]:
    session = _get_session_from_request(request)
    if not session:
        raise _AuthError(401, "Please sign in to continue.")
    return session


def require_admin(user: Dict[str, Any] = Depends(require_auth)) -> Dict[str, Any]:
    if user.get("role") != "admin":
        raise _AuthError(403, "Admin access required.")
    return user


# ================= HEALTH & META =================
@app.get("/api/health")
def health():
    return {"ok": True, "runtime": "python"}


@app.get("/api/meta")
def meta():
    return {
        "days": DAYS,
        "slots": SLOTS,
        "suggestedSkills": SUGGESTED_SKILLS,
        "priorities": PRIORITIES,
        "sectionColors": SECTION_COLORS,
    }


# ================= AUTH ENDPOINTS =================
@app.post("/api/auth/register")
async def auth_register(request: Request):
    body = await request.json()
    name = str(body.get("name", "")).strip()
    email = str(body.get("email", "")).strip().lower()
    password = body.get("password", "")
    department = str(body.get("department", "Intern")).strip() or "Intern"
    skills = body.get("skills", [])

    if not name or not email or not password:
        return _err(400, "Full name, email, and password are required.")
    if not re.match(r"^[^\s@]+@[^\s@]+\.[^\s@]+$", email):
        return _err(400, "Please enter a valid email address.")

    pw_err = _validate_strong_password(password)
    if pw_err:
        return _err(400, pw_err)

    clean_name = name[:80]
    clean_email = email[:120]
    clean_skills = (
        [str(s).strip()[:40] for s in skills if str(s).strip()][:15]
        if isinstance(skills, list)
        else []
    )

    with get_conn() as conn:
        if conn.execute("SELECT id FROM admins WHERE lower(email) = ?", (clean_email,)).fetchone():
            return _err(409, "An account with this email already exists. Please sign in.")
        if conn.execute("SELECT id FROM interns WHERE lower(email) = ?", (clean_email,)).fetchone():
            return _err(409, "An account with this email already exists. Please sign in.")

        count = conn.execute("SELECT COUNT(*) AS c FROM interns").fetchone()["c"]
        color = AVATAR_COLORS[count % len(AVATAR_COLORS)]
        cur = conn.execute(
            """
            INSERT INTO interns (name, email, password_hash, department, skills, max_hours, notes, avatar_color)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                clean_name,
                clean_email,
                hash_password(password),
                department[:60],
                json.dumps(clean_skills),
                24,
                "",
                color,
            ),
        )
        conn.commit()
        new_id = cur.lastrowid

    _trigger_sync()
    return JSONResponse(
        status_code=201,
        content={
            "ok": True,
            "id": new_id,
            "email": clean_email,
            "message": "Account created! Now log in with your email and password.",
        },
    )


@app.post("/api/auth/login")
async def auth_login(request: Request):
    body = await request.json()
    email = str(body.get("email", "")).strip().lower()
    password = body.get("password", "")
    role = str(body.get("role", "intern")).strip().lower()

    if not email or not password:
        return _err(400, "Email and password are required.")

    wait_min = _check_login_limit(request, email)
    if wait_min is not None:
        return _err(429, f"Too many failed login attempts. Please try again in {wait_min} minute(s).")

    with get_conn() as conn:
        conn.execute("DELETE FROM sessions WHERE expires_at != '' AND datetime('now') > expires_at")

        if role == "admin":
            admin = conn.execute("SELECT * FROM admins WHERE lower(email) = ?", (email,)).fetchone()
            if not admin or not verify_password(password, admin["password_hash"]):
                _record_failed_login(request, email)
                conn.commit()
                return _err(401, "Invalid credentials. Please try again.")

            _clear_failed_login(request, email)
            token = generate_session_token()
            conn.execute(
                "INSERT INTO sessions (token, role, user_id, name, email, expires_at) VALUES (?, 'admin', ?, ?, ?, datetime('now', '+24 hours'))",
                (token, admin["id"], admin["name"], admin["email"]),
            )
            conn.commit()
            return {
                "token": token,
                "user": {
                    "role": "admin",
                    "id": admin["id"],
                    "name": admin["name"],
                    "email": admin["email"],
                },
            }

        intern = conn.execute("SELECT * FROM interns WHERE lower(email) = ?", (email,)).fetchone()
        if not intern:
            _record_failed_login(request, email)
            conn.commit()
            return _err(
                404,
                "No intern account found with this email. Please register first.",
                {"needsRegister": True},
            )
        if not verify_password(password, intern["password_hash"]):
            _record_failed_login(request, email)
            conn.commit()
            return _err(401, "Invalid email or password.")

        _clear_failed_login(request, email)
        token = generate_session_token()
        conn.execute(
            "INSERT INTO sessions (token, role, user_id, name, email, expires_at) VALUES (?, 'intern', ?, ?, ?, datetime('now', '+24 hours'))",
            (token, intern["id"], intern["name"], intern["email"]),
        )
        conn.commit()
        return {
            "token": token,
            "user": {
                "role": "intern",
                "id": intern["id"],
                "name": intern["name"],
                "email": intern["email"],
            },
        }


@app.get("/api/auth/me")
def auth_me(user: Dict[str, Any] = Depends(require_auth)):
    return {
        "user": {
            "role": user["role"],
            "id": user["user_id"],
            "name": user["name"],
            "email": user["email"],
        }
    }


@app.post("/api/auth/logout")
def auth_logout(request: Request):
    session = _get_session_from_request(request)
    if session:
        with get_conn() as conn:
            conn.execute("DELETE FROM sessions WHERE token = ?", (session["token"],))
            conn.commit()
    return {"ok": True}


# ================= STATE =================
@app.get("/api/state")
def api_state(user: Dict[str, Any] = Depends(require_auth)):
    return get_state_for_user(user)


# ================= INTERNS =================
@app.post("/api/interns")
async def create_intern(request: Request, _admin: Dict[str, Any] = Depends(require_admin)):
    body = await request.json()
    name = str(body.get("name", "")).strip()
    if not name:
        return _err(400, "Name is required.")

    raw_email = str(body.get("email", "")).strip().lower()
    safe_email = raw_email or f"{re.sub(r'[^a-z0-9]+', '.', name.lower())}.{int(time.time())}@internsync.local"
    password = str(body.get("password") or "Intern@123")
    department = str(body.get("department") or "Intern").strip() or "Intern"
    skills = body.get("skills", [])
    max_hours = max(3, min(45, int(body.get("max_hours") or 24)))
    notes = str(body.get("notes") or "").strip()

    clean_skills = [str(s).strip() for s in skills if str(s).strip()] if isinstance(skills, list) else []

    try:
        with get_conn() as conn:
            count = conn.execute("SELECT COUNT(*) AS c FROM interns").fetchone()["c"]
            color = AVATAR_COLORS[count % len(AVATAR_COLORS)]
            cur = conn.execute(
                """
                INSERT INTO interns (name, email, password_hash, department, skills, max_hours, notes, avatar_color)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    name[:80],
                    safe_email,
                    hash_password(password),
                    department,
                    json.dumps(clean_skills),
                    max_hours,
                    notes,
                    color,
                ),
            )
            conn.commit()
            new_id = cur.lastrowid
    except sqlite3.IntegrityError:
        return _err(409, "An intern with that email already exists.")

    _trigger_sync()
    return JSONResponse(status_code=201, content={"id": new_id, "state": get_full_state()})


@app.put("/api/interns/{intern_id}")
async def update_intern(intern_id: int, request: Request, user: Dict[str, Any] = Depends(require_auth)):
    if user["role"] != "admin" and user["user_id"] != intern_id:
        return _err(403, "You can only update your own profile.")

    body = await request.json()
    try:
        with get_conn() as conn:
            existing = conn.execute("SELECT * FROM interns WHERE id = ?", (intern_id,)).fetchone()
            if not existing:
                return _err(404, "Intern not found.")

            skills = body.get("skills")
            next_skills = (
                json.dumps([str(s).strip() for s in skills if str(s).strip()])
                if isinstance(skills, list)
                else existing["skills"]
            )
            conn.execute(
                """
                UPDATE interns
                SET name = ?, email = ?, department = ?, skills = ?, max_hours = ?, notes = ?
                WHERE id = ?
                """,
                (
                    str(body.get("name") or existing["name"]).strip(),
                    str(body.get("email") or existing["email"]).strip().lower(),
                    str(body.get("department") or existing["department"]).strip(),
                    next_skills,
                    max(3, min(45, int(body["max_hours"]))) if "max_hours" in body else existing["max_hours"],
                    str(body["notes"]).strip() if "notes" in body else existing["notes"],
                    intern_id,
                ),
            )
            conn.commit()
    except sqlite3.IntegrityError:
        return _err(409, "Another intern already uses that email.")

    _trigger_sync()
    return {"ok": True, "state": get_state_for_user(user)}


@app.delete("/api/interns/{intern_id}")
def delete_intern(intern_id: int, _admin: Dict[str, Any] = Depends(require_admin)):
    with get_conn() as conn:
        conn.execute("DELETE FROM sessions WHERE role = 'intern' AND user_id = ?", (intern_id,))
        conn.execute("DELETE FROM interns WHERE id = ?", (intern_id,))
        conn.commit()
    _trigger_sync()
    return {"ok": True, "state": get_full_state()}


@app.put("/api/interns/{intern_id}/availability")
async def save_availability(intern_id: int, request: Request, user: Dict[str, Any] = Depends(require_auth)):
    if user["role"] != "admin" and user["user_id"] != intern_id:
        return _err(403, "You can only update your own availability.")

    body = await request.json()
    slots = body.get("slots", [])
    valid_slots = {s["id"] for s in SLOTS}

    with get_conn() as conn:
        if not conn.execute("SELECT id FROM interns WHERE id = ?", (intern_id,)).fetchone():
            return _err(404, "Intern not found.")
        conn.execute("DELETE FROM availability WHERE intern_id = ?", (intern_id,))
        for item in slots:
            day = item.get("day")
            slot = item.get("slot")
            if day in DAYS and slot in valid_slots:
                conn.execute(
                    "INSERT OR IGNORE INTO availability (intern_id, day, slot, note) VALUES (?, ?, ?, ?)",
                    (intern_id, day, slot, str(item.get("note", "")).strip()),
                )
        conn.commit()

    _trigger_sync()
    return {"ok": True, "state": get_state_for_user(user)}


# ================= SECTIONS (ADMIN ONLY) =================
@app.post("/api/sections")
async def create_section(request: Request, _admin: Dict[str, Any] = Depends(require_admin)):
    body = await request.json()
    name = str(body.get("name", "")).strip()
    if not name:
        return _err(400, "Section name is required.")

    with get_conn() as conn:
        count = conn.execute("SELECT COUNT(*) AS c FROM sections").fetchone()["c"]
        color = body.get("color") or SECTION_COLORS[count % len(SECTION_COLORS)]
        cur = conn.execute(
            "INSERT INTO sections (name, lead_name, location, description, color) VALUES (?, ?, ?, ?, ?)",
            (
                name[:80],
                str(body.get("lead_name") or "Team Lead").strip(),
                str(body.get("location") or "Main Office / Remote").strip(),
                str(body.get("description") or "").strip(),
                color,
            ),
        )
        conn.commit()
        new_id = cur.lastrowid

    _trigger_sync()
    return JSONResponse(status_code=201, content={"id": new_id, "state": get_full_state()})


@app.put("/api/sections/{section_id}")
async def update_section(section_id: int, request: Request, _admin: Dict[str, Any] = Depends(require_admin)):
    body = await request.json()
    with get_conn() as conn:
        existing = conn.execute("SELECT * FROM sections WHERE id = ?", (section_id,)).fetchone()
        if not existing:
            return _err(404, "Section not found.")
        conn.execute(
            "UPDATE sections SET name = ?, lead_name = ?, location = ?, description = ?, color = ? WHERE id = ?",
            (
                str(body.get("name") or existing["name"]).strip(),
                str(body.get("lead_name") or existing["lead_name"]).strip(),
                str(body.get("location") or existing["location"]).strip(),
                str(body["description"]).strip() if "description" in body else existing["description"],
                body.get("color") or existing["color"],
                section_id,
            ),
        )
        conn.commit()

    _trigger_sync()
    return {"ok": True, "state": get_full_state()}


@app.delete("/api/sections/{section_id}")
def delete_section(section_id: int, _admin: Dict[str, Any] = Depends(require_admin)):
    with get_conn() as conn:
        conn.execute("DELETE FROM sections WHERE id = ?", (section_id,))
        conn.commit()
    _trigger_sync()
    return {"ok": True, "state": get_full_state()}


# ================= TASKS (ADMIN ONLY) =================
@app.post("/api/tasks")
async def create_task(request: Request, _admin: Dict[str, Any] = Depends(require_admin)):
    body = await request.json()
    section_id = body.get("section_id")
    title = str(body.get("title", "")).strip()
    if not section_id or not title:
        return _err(400, "Section and task topic are required.")

    valid_slots = {s["id"] for s in SLOTS}
    day = body.get("day", "Flexible")
    raw_slot = body.get("slot", "flexible")
    custom_time = str(body.get("custom_time", "")).strip()[:40]
    resolved_slot = (
        _infer_slot_from_custom_time(custom_time)
        if raw_slot == "custom"
        else (raw_slot if raw_slot in valid_slots else "flexible")
    )
    skills = body.get("required_skills", [])
    clean_skills = [str(s).strip() for s in skills if str(s).strip()] if isinstance(skills, list) else []
    priority = body.get("priority", "medium")

    with get_conn() as conn:
        if not conn.execute("SELECT id FROM sections WHERE id = ?", (int(section_id),)).fetchone():
            return _err(404, "Selected section does not exist.")
        cur = conn.execute(
            """
            INSERT INTO tasks (section_id, title, description, day, slot, custom_time, estimated_hours, interns_needed, required_skills, priority)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                int(section_id),
                title[:140],
                str(body.get("description") or "").strip(),
                day if day in DAYS else "Flexible",
                resolved_slot,
                custom_time,
                max(1, min(12, int(body.get("estimated_hours") or 3))),
                max(1, min(10, int(body.get("interns_needed") or 1))),
                json.dumps(clean_skills),
                priority if priority in PRIORITIES else "medium",
            ),
        )
        conn.commit()
        new_id = cur.lastrowid

    _trigger_sync()
    return JSONResponse(status_code=201, content={"id": new_id, "state": get_full_state()})


@app.put("/api/tasks/{task_id}")
async def update_task(task_id: int, request: Request, _admin: Dict[str, Any] = Depends(require_admin)):
    body = await request.json()
    valid_slots = {s["id"] for s in SLOTS}

    with get_conn() as conn:
        existing = conn.execute("SELECT * FROM tasks WHERE id = ?", (task_id,)).fetchone()
        if not existing:
            return _err(404, "Task not found.")

        custom_time = str(body["custom_time"]).strip()[:40] if "custom_time" in body else existing["custom_time"]
        raw_slot = body.get("slot")
        if raw_slot:
            resolved_slot = (
                _infer_slot_from_custom_time(custom_time)
                if raw_slot == "custom"
                else (raw_slot if raw_slot in valid_slots else "flexible")
            )
        else:
            resolved_slot = existing["slot"]

        skills = body.get("required_skills")
        next_skills = (
            json.dumps([str(s).strip() for s in skills if str(s).strip()])
            if isinstance(skills, list)
            else existing["required_skills"]
        )
        day = body.get("day")
        priority = body.get("priority")

        conn.execute(
            """
            UPDATE tasks
            SET section_id = ?, title = ?, description = ?, day = ?, slot = ?, custom_time = ?,
                estimated_hours = ?, interns_needed = ?, required_skills = ?, priority = ?
            WHERE id = ?
            """,
            (
                int(body["section_id"]) if body.get("section_id") else existing["section_id"],
                str(body.get("title") or existing["title"]).strip()[:140],
                str(body["description"]).strip() if "description" in body else existing["description"],
                (day if day in DAYS else "Flexible") if day else existing["day"],
                resolved_slot,
                custom_time,
                max(1, min(12, int(body["estimated_hours"]))) if "estimated_hours" in body else existing["estimated_hours"],
                max(1, min(10, int(body["interns_needed"]))) if "interns_needed" in body else existing["interns_needed"],
                next_skills,
                (priority if priority in PRIORITIES else existing["priority"]) if priority else existing["priority"],
                task_id,
            ),
        )
        conn.commit()

    _trigger_sync()
    return {"ok": True, "state": get_full_state()}


@app.delete("/api/tasks/{task_id}")
def delete_task(task_id: int, _admin: Dict[str, Any] = Depends(require_admin)):
    with get_conn() as conn:
        conn.execute("DELETE FROM tasks WHERE id = ?", (task_id,))
        conn.commit()
    _trigger_sync()
    return {"ok": True, "state": get_full_state()}


# ================= AI AUTO-ASSIGNMENT (ADMIN ONLY) =================
@app.post("/api/ai/assign")
async def ai_assign(request: Request, _admin: Dict[str, Any] = Depends(require_admin)):
    body = await request.json() if await request.body() else {}
    mode = str(body.get("mode", "unassigned"))
    strategy = str(body.get("strategy", "balanced"))
    section_id = body.get("sectionId")
    use_gemini = bool(body.get("useGemini", False))
    gemini_api_key = str(body.get("geminiApiKey", ""))

    state = get_full_state()
    result = await run_ai_assignment(
        interns=state["interns"],
        sections=state["sections"],
        tasks=state["tasks"],
        existing_assignments=state["assignments"],
        mode=mode,
        strategy=strategy,
        section_id=int(section_id) if section_id else None,
        use_gemini=use_gemini,
        gemini_api_key=gemini_api_key,
    )

    with get_conn() as conn:
        if mode == "reoptimize":
            if section_id:
                conn.execute(
                    "DELETE FROM assignments WHERE locked = 0 AND task_id IN (SELECT id FROM tasks WHERE section_id = ?)",
                    (int(section_id),),
                )
            else:
                conn.execute("DELETE FROM assignments WHERE locked = 0")

        for a in result["newAssignments"]:
            conn.execute(
                """
                INSERT OR REPLACE INTO assignments
                (task_id, intern_id, assigned_day, assigned_slot, match_score, ai_reason, assigned_by, locked, status)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    a["task_id"],
                    a["intern_id"],
                    a["assigned_day"],
                    a["assigned_slot"],
                    a["match_score"],
                    a["ai_reason"],
                    a["assigned_by"],
                    1 if a.get("locked") else 0,
                    a.get("status", "pending"),
                ),
            )
        conn.commit()

    _trigger_sync()
    return {
        "ok": True,
        "engine": result["engine"],
        "warning": result.get("warning"),
        "metrics": result["metrics"],
        "unfilled": result["unfilled"],
        "state": get_full_state(),
    }


# ================= ASSIGNMENTS =================
@app.post("/api/assignments")
async def create_assignment(request: Request, _admin: Dict[str, Any] = Depends(require_admin)):
    body = await request.json()
    task_id = body.get("task_id")
    intern_id = body.get("intern_id")
    assigned_day = body.get("assigned_day")
    assigned_slot = body.get("assigned_slot")
    ai_reason = str(body.get("ai_reason") or "Manually assigned by Lead")

    if not task_id or not intern_id or not assigned_day or not assigned_slot:
        return _err(400, "task_id, intern_id, assigned_day, and assigned_slot are required.")

    with get_conn() as conn:
        conflict = conn.execute(
            """
            SELECT a.id, t.title FROM assignments a
            JOIN tasks t ON t.id = a.task_id
            WHERE a.intern_id = ? AND a.assigned_day = ? AND a.assigned_slot = ? AND a.task_id != ?
            """,
            (int(intern_id), assigned_day, assigned_slot, int(task_id)),
        ).fetchone()
        if conflict:
            return _err(
                409,
                f'Intern is already assigned to "{conflict["title"]}" during {assigned_day} ({assigned_slot}).',
            )

        conn.execute(
            """
            INSERT OR REPLACE INTO assignments
            (task_id, intern_id, assigned_day, assigned_slot, match_score, ai_reason, assigned_by, locked, status)
            VALUES (?, ?, ?, ?, 100, ?, 'manual', 1, 'pending')
            """,
            (int(task_id), int(intern_id), assigned_day, assigned_slot, ai_reason),
        )
        conn.commit()

    _trigger_sync()
    return JSONResponse(status_code=201, content={"ok": True, "state": get_full_state()})


@app.patch("/api/assignments/{assignment_id}")
async def update_assignment(assignment_id: int, request: Request, user: Dict[str, Any] = Depends(require_auth)):
    body = await request.json()
    valid_statuses = {"pending", "in_progress", "completed"}

    with get_conn() as conn:
        existing = conn.execute("SELECT * FROM assignments WHERE id = ?", (assignment_id,)).fetchone()
        if not existing:
            return _err(404, "Assignment not found.")
        if user["role"] != "admin" and existing["intern_id"] != user["user_id"]:
            return _err(403, "You can only update your own assigned tasks.")

        locked = (
            (1 if body["locked"] else 0)
            if (user["role"] == "admin" and "locked" in body)
            else existing["locked"]
        )
        status = body.get("status") if body.get("status") in valid_statuses else existing["status"]
        conn.execute("UPDATE assignments SET locked = ?, status = ? WHERE id = ?", (locked, status, assignment_id))
        conn.commit()

    _trigger_sync()
    return {"ok": True, "state": get_state_for_user(user)}


@app.delete("/api/assignments/{assignment_id}")
def delete_assignment(assignment_id: int, _admin: Dict[str, Any] = Depends(require_admin)):
    with get_conn() as conn:
        conn.execute("DELETE FROM assignments WHERE id = ?", (assignment_id,))
        conn.commit()
    _trigger_sync()
    return {"ok": True, "state": get_full_state()}


@app.post("/api/assignments/clear")
def clear_assignments(_admin: Dict[str, Any] = Depends(require_admin)):
    with get_conn() as conn:
        conn.execute("DELETE FROM assignments WHERE locked = 0")
        conn.commit()
    _trigger_sync()
    return {"ok": True, "state": get_full_state()}


@app.post("/api/demo/reset")
def demo_reset(_admin: Dict[str, Any] = Depends(require_admin)):
    reset_demo_data()
    _trigger_sync()
    return {"ok": True, "state": get_full_state()}


# ================= SERVE BUILT FRONTEND =================
CLIENT_DIST = Path(__file__).resolve().parent.parent / "client" / "dist"
if CLIENT_DIST.exists():
    assets_dir = CLIENT_DIST / "assets"
    if assets_dir.exists():
        app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="assets")

    @app.get("/{full_path:path}")
    def serve_spa(full_path: str):
        if full_path.startswith("api/"):
            return _err(404, "Not found.")
        candidate = CLIENT_DIST / full_path
        if full_path and candidate.exists() and candidate.is_file():
            return FileResponse(str(candidate))
        return FileResponse(str(CLIENT_DIST / "index.html"))


if __name__ == "__main__":
    import uvicorn

    uvicorn.run("main:app", host="127.0.0.1", port=4000, reload=False)
