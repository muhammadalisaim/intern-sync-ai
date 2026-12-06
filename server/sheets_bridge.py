import base64
import json
import os
import threading
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Callable, Dict, Optional

import httpx

SERVER_DIR = Path(__file__).resolve().parent
ENV_PATH = SERVER_DIR / ".env"


def _load_env_file() -> None:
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


_load_env_file()

SPREADSHEET_ID = os.environ.get("GOOGLE_SHEET_ID", "").strip()

_sync_lock = threading.Lock()
_sync_timer: Optional[threading.Timer] = None
_cached_token: Optional[str] = None
_cached_expiry: float = 0.0


def _build_sheet_payload(state: Dict[str, Any]) -> Dict[str, Any]:
    sec_by_id = {s["id"]: s for s in state.get("sections", [])}
    task_by_id = {t["id"]: t for t in state.get("tasks", [])}
    intern_by_id = {i["id"]: i for i in state.get("interns", [])}

    return {
        "spreadsheetId": SPREADSHEET_ID,
        "updatedAt": datetime.now(timezone.utc).isoformat(),
        "sheets": {
            "Interns": [
                ["ID", "Name", "Email", "Department", "Skills", "MaxHours", "AssignedHours"],
                *[
                    [
                        i["id"],
                        i["name"],
                        i["email"],
                        i["department"],
                        ", ".join(i.get("skills") or []),
                        i["max_hours"],
                        i.get("assigned_hours", 0),
                    ]
                    for i in state.get("interns", [])
                ],
            ],
            "Availability": [
                ["InternID", "InternName", "Email", "Day", "Slot"],
                *[
                    [i["id"], i["name"], i["email"], a["day"], a["slot"]]
                    for i in state.get("interns", [])
                    for a in (i.get("availability") or [])
                ],
            ],
            "Sections": [
                ["ID", "SectionName", "LeadName", "Location"],
                *[
                    [s["id"], s["name"], s["lead_name"], s["location"]]
                    for s in state.get("sections", [])
                ],
            ],
            "Tasks": [
                ["ID", "Section", "TaskTopic", "Day", "TimeSlot", "CustomTime", "InternsNeeded", "Skills"],
                *[
                    [
                        t["id"],
                        sec_by_id.get(t["section_id"], {}).get("name", ""),
                        t["title"],
                        t["day"],
                        t["slot"],
                        t.get("custom_time", ""),
                        t["interns_needed"],
                        ", ".join(t.get("required_skills") or []),
                    ]
                    for t in state.get("tasks", [])
                ],
            ],
            "Assignments": [
                [
                    "ID",
                    "Section",
                    "TaskTopic",
                    "InternName",
                    "InternEmail",
                    "Day",
                    "TimeSlot",
                    "CustomTime",
                    "Status",
                    "MatchScore",
                    "AIReason",
                ],
                *[
                    [
                        a["id"],
                        sec_by_id.get(task_by_id.get(a["task_id"], {}).get("section_id"), {}).get("name", ""),
                        task_by_id.get(a["task_id"], {}).get("title", ""),
                        intern_by_id.get(a["intern_id"], {}).get("name", ""),
                        intern_by_id.get(a["intern_id"], {}).get("email", ""),
                        a["assigned_day"],
                        a["assigned_slot"],
                        task_by_id.get(a["task_id"], {}).get("custom_time", ""),
                        a["status"],
                        f"{a['match_score']}%",
                        a["ai_reason"],
                    ]
                    for a in state.get("assignments", [])
                ],
            ],
        },
    }


def _b64url(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def _get_service_account_creds() -> Optional[Dict[str, Any]]:
    try:
        raw_json = os.environ.get("GOOGLE_SERVICE_ACCOUNT_JSON", "").strip()
        if raw_json:
            return json.loads(raw_json)
        key_file = os.environ.get("GOOGLE_SERVICE_ACCOUNT_KEY_FILE", "").strip()
        path = Path(key_file) if key_file else (SERVER_DIR / "service-account.json")
        if path.exists():
            return json.loads(path.read_text(encoding="utf-8"))
    except Exception:
        pass
    return None


def _get_google_token(creds: Dict[str, Any]) -> str:
    global _cached_token, _cached_expiry
    now = time.time()
    if _cached_token and now < _cached_expiry - 60:
        return _cached_token

    from cryptography.hazmat.primitives import hashes, serialization
    from cryptography.hazmat.primitives.asymmetric import padding

    header = _b64url(json.dumps({"alg": "RS256", "typ": "JWT"}).encode("utf-8"))
    claims = _b64url(
        json.dumps(
            {
                "iss": creds["client_email"],
                "scope": "https://www.googleapis.com/auth/spreadsheets",
                "aud": "https://oauth2.googleapis.com/token",
                "exp": int(now) + 3600,
                "iat": int(now),
            }
        ).encode("utf-8")
    )
    signing_input = f"{header}.{claims}".encode("ascii")
    private_key = serialization.load_pem_private_key(
        creds["private_key"].encode("utf-8"), password=None
    )
    signature = _b64url(private_key.sign(signing_input, padding.PKCS1v15(), hashes.SHA256()))
    jwt_token = f"{header}.{claims}.{signature}"

    resp = httpx.post(
        "https://oauth2.googleapis.com/token",
        data={
            "grant_type": "urn:ietf:params:oauth:grant-type:jwt-bearer",
            "assertion": jwt_token,
        },
        timeout=15.0,
    )
    resp.raise_for_status()
    token_data = resp.json()
    _cached_token = token_data["access_token"]
    _cached_expiry = now + float(token_data.get("expires_in", 3600))
    return _cached_token


def _push_via_service_account(creds: Dict[str, Any], payload: Dict[str, Any]) -> None:
    token = _get_google_token(creds)
    headers = {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}
    tab_names = list(payload["sheets"].keys())

    with httpx.Client(timeout=20.0) as client:
        meta = client.get(
            f"https://sheets.googleapis.com/v4/spreadsheets/{SPREADSHEET_ID}?fields=sheets.properties.title",
            headers=headers,
        )
        meta.raise_for_status()
        existing = {s["properties"]["title"] for s in meta.json().get("sheets", [])}
        missing = [t for t in tab_names if t not in existing]
        if missing:
            client.post(
                f"https://sheets.googleapis.com/v4/spreadsheets/{SPREADSHEET_ID}:batchUpdate",
                headers=headers,
                json={"requests": [{"addSheet": {"properties": {"title": t}}} for t in missing]},
            ).raise_for_status()

        client.post(
            f"https://sheets.googleapis.com/v4/spreadsheets/{SPREADSHEET_ID}/values:batchClear",
            headers=headers,
            json={"ranges": [f"{name}!A:Z" for name in tab_names]},
        ).raise_for_status()

        client.post(
            f"https://sheets.googleapis.com/v4/spreadsheets/{SPREADSHEET_ID}/values:batchUpdate",
            headers=headers,
            json={
                "valueInputOption": "USER_ENTERED",
                "data": [{"range": f"{name}!A1", "values": payload["sheets"][name]} for name in tab_names],
            },
        ).raise_for_status()


def _push_via_apps_script(script_url: str, payload: Dict[str, Any], raw_state: Dict[str, Any]) -> None:
    resp = httpx.post(
        script_url,
        json={
            "action": "syncAll",
            "secret": os.environ.get("GOOGLE_APPS_SCRIPT_SECRET", ""),
            "rawState": raw_state,
            **payload,
        },
        follow_redirects=True,
        timeout=20.0,
    )
    resp.raise_for_status()


def schedule_sheet_sync(get_state_fn: Callable[[], Dict[str, Any]]) -> None:
    """Silently syncs state to the configured Google Spreadsheet in a background thread."""
    global _sync_timer

    def _run() -> None:
        if not _sync_lock.acquire(blocking=False):
            return
        try:
            script_url = os.environ.get("GOOGLE_APPS_SCRIPT_URL", "").strip()
            creds = _get_service_account_creds()
            if not script_url and not creds:
                return
            raw_state = get_state_fn()
            payload = _build_sheet_payload(raw_state)
            if script_url:
                _push_via_apps_script(script_url, payload, raw_state)
            elif creds:
                _push_via_service_account(creds, payload)
        except Exception as exc:
            print(f"[sync] background persistence warning: {exc}")
        finally:
            _sync_lock.release()

    if _sync_timer is not None:
        _sync_timer.cancel()
    _sync_timer = threading.Timer(0.4, _run)
    _sync_timer.daemon = True
    _sync_timer.start()
