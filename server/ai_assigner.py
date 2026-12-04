import json
import math
import os
import re
from typing import Any, Dict, List, Optional, Set, Tuple

import httpx

from constants import DAYS, SLOTS

PRIORITY_WEIGHT = {
    "critical": 4,
    "high": 3,
    "medium": 2,
    "low": 1,
}

SKILL_CLUSTERS = [
    ["react", "javascript", "typescript", "frontend", "html", "css", "ui", "web"],
    ["node.js", "node", "express", "backend", "api", "sql", "database", "devops"],
    ["python", "data analysis", "sql", "analytics", "machine learning", "ml", "data"],
    ["ui/ux design", "figma", "design", "wireframe", "ux", "ui", "research"],
    ["qa testing", "qa", "testing", "automation", "regression", "bug"],
    ["content writing", "marketing", "copywriting", "growth", "seo", "social"],
    ["mobile", "react native", "flutter", "ios", "android"],
]

SLOT_ORDER = [s["id"] for s in SLOTS]
SLOT_LABEL = {s["id"]: f"{s['label']} ({s['range']})" for s in SLOTS}


def _norm(val: Any) -> str:
    return str(val or "").strip().lower()


def _skill_affinity(required_skill: str, intern_skills: List[str], intern_text: str) -> Tuple[float, Optional[str], str]:
    req = _norm(required_skill)
    norm_skills = [_norm(s) for s in intern_skills]

    if req in norm_skills:
        return 1.0, required_skill, "exact"

    for s in norm_skills:
        if s and (s in req or req in s):
            return 0.78, s, "partial"

    for cluster in SKILL_CLUSTERS:
        if req in cluster:
            for s in norm_skills:
                if s in cluster:
                    return 0.55, s, "related"

    if req and req in intern_text:
        return 0.45, req, "bio"

    return 0.0, None, "none"


def _compute_candidate_score(
    intern: Dict[str, Any],
    task: Dict[str, Any],
    section: Optional[Dict[str, Any]],
    day: str,
    slot: str,
    current_hours: int,
    booked_slots: Set[str],
    strategy: str,
) -> Dict[str, Any]:
    intern_skills = intern.get("skills") or []
    required_skills = list(task.get("required_skills") or [])
    intern_text = _norm(f"{intern.get('department', '')} {intern.get('notes', '')} {' '.join(intern_skills)}")

    # Infer skills from task topic + section name if none explicitly tagged
    if not required_skills:
        topic_text = _norm(f"{task.get('title', '')} {task.get('description', '')} {(section or {}).get('name', '')}")
        inferred: List[str] = []
        for cluster in SKILL_CLUSTERS:
            for kw in cluster:
                if len(kw) >= 2 and re.search(rf"\b{re.escape(kw)}\b", topic_text, flags=re.IGNORECASE):
                    inferred.append(kw)
                    break
        required_skills = inferred

    skill_ratio = 0.7
    exact_matches: List[str] = []
    related_matches: List[str] = []

    if required_skills:
        total = 0.0
        for req in required_skills:
            score, matched, match_type = _skill_affinity(req, intern_skills, intern_text)
            total += score
            if match_type in ("exact", "partial"):
                exact_matches.append(req)
            elif match_type in ("related", "bio") and matched:
                related_matches.append(f"{req} via {matched}")
        skill_ratio = total / len(required_skills)

    section_text = _norm(
        f"{(section or {}).get('name', '')} {(section or {}).get('description', '')} {task.get('title', '')}"
    )
    dept_tokens = [w for w in re.split(r"[\s/&,-]+", _norm(intern.get("department", ""))) if len(w) > 2]
    dept_hits = sum(1 for tok in dept_tokens if tok in section_text)
    dept_ratio = min(1.0, dept_hits / max(1.0, len(dept_tokens) * 0.6)) if dept_tokens else 0.4

    max_h = max(3, int(intern.get("max_hours") or 18))
    fairness_ratio = max(0.0, 1.0 - (current_hours / max_h))

    same_day = [k for k in booked_slots if k.startswith(f"{day}::")]
    if len(same_day) == 0:
        continuity_ratio = 0.85
    elif len(same_day) == 1:
        existing_idx = SLOT_ORDER.index(same_day[0].split("::")[1]) if same_day[0].split("::")[1] in SLOT_ORDER else 0
        this_idx = SLOT_ORDER.index(slot) if slot in SLOT_ORDER else 0
        continuity_ratio = 1.0 if abs(existing_idx - this_idx) == 1 else 0.5
    else:
        continuity_ratio = 0.25

    w_skill, w_fair, w_dept, w_cont = 0.52, 0.28, 0.12, 0.08
    if strategy == "skill_first":
        w_skill, w_fair, w_dept, w_cont = 0.68, 0.12, 0.14, 0.06
    elif strategy == "workload_first":
        w_skill, w_fair, w_dept, w_cont = 0.30, 0.50, 0.10, 0.10

    raw = skill_ratio * w_skill + fairness_ratio * w_fair + dept_ratio * w_dept + continuity_ratio * w_cont
    match_score = max(40, min(99, round(raw * 100)))

    reasons: List[str] = []
    if exact_matches:
        reasons.append(f"Matched skills: {', '.join(exact_matches)}")
    elif related_matches:
        reasons.append(f"Related expertise ({related_matches[0]})")
    elif not required_skills:
        reasons.append("General availability fit")
    else:
        reasons.append("Best available coverage")

    reasons.append(f"Available {day} {SLOT_LABEL.get(slot, slot)}")
    after_h = current_hours + int(task.get("estimated_hours") or 3)
    reasons.append(f"Load: {after_h}/{max_h}h")

    return {"matchScore": match_score, "reason": " • ".join(reasons)}


def _diagnose_unfilled(
    task: Dict[str, Any],
    interns: List[Dict[str, Any]],
    booked_by_intern: Dict[int, Set[str]],
    hours_by_intern: Dict[int, int],
    assigned_intern_ids: Set[int],
) -> str:
    fixed_day = task["day"] if task.get("day") and task["day"] != "Flexible" else None
    fixed_slot = task["slot"] if task.get("slot") and task["slot"] != "flexible" else None

    available_count = 0
    busy_count = 0
    over_cap = 0

    for intern in interns:
        iid = intern["id"]
        if iid in assigned_intern_ids:
            continue
        matching_avail = [
            a
            for a in (intern.get("availability") or [])
            if (not fixed_day or a["day"] == fixed_day) and (not fixed_slot or a["slot"] == fixed_slot)
        ]
        if not matching_avail:
            continue
        available_count += 1
        booked = booked_by_intern.get(iid, set())
        free_slots = [a for a in matching_avail if f"{a['day']}::{a['slot']}" not in booked]
        if not free_slots:
            busy_count += 1
            continue
        if hours_by_intern.get(iid, 0) + int(task.get("estimated_hours") or 3) > int(intern.get("max_hours") or 18):
            over_cap += 1

    time_desc = (
        f"{fixed_day or 'Any day'} {SLOT_LABEL.get(fixed_slot, fixed_slot) if fixed_slot else 'any slot'}"
        if (fixed_day or fixed_slot)
        else "any open slot"
    )

    if available_count == 0:
        return f"No interns marked availability for {time_desc}."
    if busy_count == available_count:
        return f"{available_count} intern(s) are free for {time_desc}, but already assigned in that slot."
    if over_cap > 0:
        return f"{over_cap} free intern(s) for {time_desc} reached their weekly hour limit."
    return f"Not enough remaining available interns for {time_desc}."


def run_deterministic_ai(
    interns: List[Dict[str, Any]],
    sections: List[Dict[str, Any]],
    tasks: List[Dict[str, Any]],
    existing_assignments: List[Dict[str, Any]],
    mode: str = "unassigned",
    strategy: str = "balanced",
    section_id: Optional[int] = None,
) -> Dict[str, Any]:
    section_by_id = {s["id"]: s for s in sections}
    task_by_id = {t["id"]: t for t in tasks}

    kept = []
    for a in existing_assignments:
        if a.get("locked"):
            kept.append(a)
        elif mode == "unassigned":
            kept.append(a)
        elif section_id and (task_by_id.get(a["task_id"], {}).get("section_id") != int(section_id)):
            kept.append(a)

    booked_by_intern: Dict[int, Set[str]] = {i["id"]: set() for i in interns}
    hours_by_intern: Dict[int, int] = {i["id"]: 0 for i in interns}
    assigned_by_task: Dict[int, Set[int]] = {}

    for a in kept:
        iid = a["intern_id"]
        booked_by_intern.setdefault(iid, set()).add(f"{a['assigned_day']}::{a['assigned_slot']}")
        t = task_by_id.get(a["task_id"])
        hours_by_intern[iid] = hours_by_intern.get(iid, 0) + int((t or {}).get("estimated_hours") or 3)
        assigned_by_task.setdefault(a["task_id"], set()).add(iid)

    target_tasks = [t for t in tasks if (not section_id or t["section_id"] == int(section_id))]
    target_tasks.sort(
        key=lambda t: (
            PRIORITY_WEIGHT.get(t.get("priority", "medium"), 2),
            (2 if t.get("day") != "Flexible" else 0) + (1 if t.get("slot") != "flexible" else 0),
            len(t.get("required_skills") or []),
        ),
        reverse=True,
    )

    new_assignments: List[Dict[str, Any]] = []
    unfilled: List[Dict[str, Any]] = []

    for task in target_tasks:
        already = assigned_by_task.setdefault(task["id"], set())
        needed = max(1, int(task.get("interns_needed") or 1))
        remaining = needed - len(already)
        if remaining <= 0:
            continue

        section = section_by_id.get(task["section_id"])
        fixed_day = task["day"] if task.get("day") and task["day"] != "Flexible" else None
        fixed_slot = task["slot"] if task.get("slot") and task["slot"] != "flexible" else None
        est_hours = int(task.get("estimated_hours") or 3)

        while remaining > 0:
            best = None
            for intern in interns:
                iid = intern["id"]
                if iid in already:
                    continue
                cur_h = hours_by_intern.get(iid, 0)
                if cur_h + est_hours > int(intern.get("max_hours") or 18):
                    continue
                booked = booked_by_intern.get(iid, set())
                candidates = [
                    a
                    for a in (intern.get("availability") or [])
                    if (not fixed_day or a["day"] == fixed_day)
                    and (not fixed_slot or a["slot"] == fixed_slot)
                    and f"{a['day']}::{a['slot']}" not in booked
                ]
                for av in candidates:
                    ev = _compute_candidate_score(
                        intern, task, section, av["day"], av["slot"], cur_h, booked, strategy
                    )
                    if best is None or ev["matchScore"] > best["matchScore"]:
                        best = {
                            "intern": intern,
                            "day": av["day"],
                            "slot": av["slot"],
                            "matchScore": ev["matchScore"],
                            "reason": ev["reason"],
                        }

            if best is None:
                unfilled.append(
                    {
                        "task_id": task["id"],
                        "task_title": task["title"],
                        "section_name": (section or {}).get("name", "Section"),
                        "missing_count": remaining,
                        "reason": _diagnose_unfilled(
                            task, interns, booked_by_intern, hours_by_intern, already
                        ),
                    }
                )
                break

            chosen = best["intern"]
            already.add(chosen["id"])
            booked_by_intern[chosen["id"]].add(f"{best['day']}::{best['slot']}")
            hours_by_intern[chosen["id"]] = hours_by_intern.get(chosen["id"], 0) + est_hours

            new_assignments.append(
                {
                    "task_id": task["id"],
                    "intern_id": chosen["id"],
                    "assigned_day": best["day"],
                    "assigned_slot": best["slot"],
                    "match_score": best["matchScore"],
                    "ai_reason": best["reason"],
                    "assigned_by": "ai-engine",
                    "locked": False,
                    "status": "pending",
                }
            )
            remaining -= 1

    utils = [
        hours_by_intern.get(i["id"], 0) / max(3, int(i.get("max_hours") or 18))
        for i in interns
    ]
    avg_u = sum(utils) / len(utils) if utils else 0.0
    var_u = sum((u - avg_u) ** 2 for u in utils) / len(utils) if utils else 0.0
    fairness = max(0, min(100, round((1.0 - math.sqrt(var_u)) * 100)))

    return {
        "engine": "Python Constraint AI Optimizer",
        "keptAssignments": kept,
        "newAssignments": new_assignments,
        "unfilled": unfilled,
        "metrics": {
            "newlyAssigned": len(new_assignments),
            "keptCount": len(kept),
            "unfilledCount": sum(u["missing_count"] for u in unfilled),
            "avgNewMatchScore": round(
                sum(a["match_score"] for a in new_assignments) / len(new_assignments)
            )
            if new_assignments
            else 0,
            "fairnessScore": fairness,
        },
    }


async def run_ai_assignment(
    interns: List[Dict[str, Any]],
    sections: List[Dict[str, Any]],
    tasks: List[Dict[str, Any]],
    existing_assignments: List[Dict[str, Any]],
    mode: str = "unassigned",
    strategy: str = "balanced",
    section_id: Optional[int] = None,
    use_gemini: bool = False,
    gemini_api_key: str = "",
) -> Dict[str, Any]:
    api_key = (gemini_api_key or "").strip() or os.environ.get("GEMINI_API_KEY", "").strip()
    deterministic = run_deterministic_ai(
        interns, sections, tasks, existing_assignments, mode, strategy, section_id
    )

    if not use_gemini or not api_key:
        return deterministic

    try:
        payload = {
            "strategy": strategy,
            "interns": [
                {
                    "id": i["id"],
                    "name": i["name"],
                    "department": i["department"],
                    "skills": i["skills"],
                    "max_hours": i["max_hours"],
                    "availability": [{"day": a["day"], "slot": a["slot"]} for a in i["availability"]],
                }
                for i in interns
            ],
            "sections": [{"id": s["id"], "name": s["name"]} for s in sections],
            "tasks": [
                {
                    "id": t["id"],
                    "section_id": t["section_id"],
                    "title": t["title"],
                    "day": t["day"],
                    "slot": t["slot"],
                    "interns_needed": t["interns_needed"],
                    "required_skills": t["required_skills"],
                }
                for t in tasks
                if not section_id or t["section_id"] == int(section_id)
            ],
        }
        prompt = (
            "Assign available interns to open tasks strictly respecting their availability and no double booking.\n"
            'Return ONLY JSON: {"assignments":[{"task_id":int,"intern_id":int,"assigned_day":str,'
            '"assigned_slot":"morning|afternoon|late_afternoon","match_score":int,"ai_reason":str}]}\n'
            f"Input:\n{json.dumps(payload)}"
        )

        async with httpx.AsyncClient(timeout=20.0) as client:
            resp = await client.post(
                f"https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key={api_key}",
                json={
                    "contents": [{"parts": [{"text": prompt}]}],
                    "generationConfig": {"responseMimeType": "application/json", "temperature": 0.2},
                },
            )
            resp.raise_for_status()
            data = resp.json()

        text = data["candidates"][0]["content"]["parts"][0]["text"]
        parsed = json.loads(text)
        llm_items = parsed.get("assignments", [])

        intern_map = {i["id"]: i for i in interns}
        task_map = {t["id"]: t for t in tasks}
        booked = {i["id"]: set() for i in interns}
        hours = {i["id"]: 0 for i in interns}
        task_interns: Dict[int, Set[int]] = {}

        for a in deterministic["keptAssignments"]:
            booked.setdefault(a["intern_id"], set()).add(f"{a['assigned_day']}::{a['assigned_slot']}")
            hours[a["intern_id"]] = hours.get(a["intern_id"], 0) + int(
                task_map.get(a["task_id"], {}).get("estimated_hours", 3)
            )
            task_interns.setdefault(a["task_id"], set()).add(a["intern_id"])

        validated = []
        for item in llm_items:
            intern = intern_map.get(int(item.get("intern_id", 0)))
            task = task_map.get(int(item.get("task_id", 0)))
            day = item.get("assigned_day")
            slot = item.get("assigned_slot")
            if not intern or not task or day not in DAYS or slot not in SLOT_ORDER:
                continue
            if task["day"] != "Flexible" and task["day"] != day:
                continue
            if task["slot"] != "flexible" and task["slot"] != slot:
                continue
            if not any(a["day"] == day and a["slot"] == slot for a in intern["availability"]):
                continue
            key = f"{day}::{slot}"
            if key in booked[intern["id"]]:
                continue
            assigned_set = task_interns.setdefault(task["id"], set())
            if intern["id"] in assigned_set or len(assigned_set) >= int(task.get("interns_needed", 1)):
                continue
            next_h = hours[intern["id"]] + int(task.get("estimated_hours", 3))
            if next_h > int(intern.get("max_hours", 18)):
                continue

            booked[intern["id"]].add(key)
            hours[intern["id"]] = next_h
            assigned_set.add(intern["id"])
            validated.append(
                {
                    "task_id": task["id"],
                    "intern_id": intern["id"],
                    "assigned_day": day,
                    "assigned_slot": slot,
                    "match_score": max(50, min(99, int(item.get("match_score", 88)))),
                    "ai_reason": str(item.get("ai_reason", "Assigned by Gemini AI.")),
                    "assigned_by": "gemini-ai",
                    "locked": False,
                    "status": "pending",
                }
            )

        backfill = run_deterministic_ai(
            interns, sections, tasks, deterministic["keptAssignments"] + validated, "unassigned", strategy, section_id
        )
        all_new = validated + backfill["newAssignments"]
        return {
            "engine": "Gemini 2.5 Flash AI + Python Verifier" if validated else deterministic["engine"],
            "keptAssignments": deterministic["keptAssignments"],
            "newAssignments": all_new,
            "unfilled": backfill["unfilled"],
            "metrics": {
                "newlyAssigned": len(all_new),
                "keptCount": len(deterministic["keptAssignments"]),
                "unfilledCount": sum(u["missing_count"] for u in backfill["unfilled"]),
                "avgNewMatchScore": round(sum(a["match_score"] for a in all_new) / len(all_new))
                if all_new
                else 0,
                "fairnessScore": backfill["metrics"]["fairnessScore"],
            },
        }
    except Exception as exc:
        return {**deterministic, "warning": f"Gemini unavailable ({exc}); used Python AI Optimizer."}
