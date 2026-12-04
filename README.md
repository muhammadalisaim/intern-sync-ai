# InternSync AI — Intern Availability & AI Task Assignment System

## Tech Stack
- **Backend**: Python 3 + FastAPI + Uvicorn + SQLite (`server/main.py`, `server/db.py`, `server/ai_assigner.py`, `server/sheets_bridge.py`)
- **Frontend**: React 19 + Vite + Tailwind CSS + Lucide Icons (`client/`)

## Features
1. **Role-Based Authentication & Security**:
   - Admin / Lead Login & Intern Login + Self-Registration.
   - `scrypt` salted password hashing, 24-hour expiring session tokens, brute-force login rate limiting, and strict security HTTP headers.
2. **Intern Portal**:
   - Tap weekly availability slots (auto-saves immediately), manage skills, view AI-assigned tasks (with live auto-refresh), and mark tasks Done.
3. **Admin / Lead Dashboard**:
   - View team availability matrix (free vs. assigned), add sections and tasks (Section, Task Topic, Day, Time or Custom Time), and run one-click **AI Auto-Assign**.

## Quick Start

```bash
cd /home/manager/.gemini/antigravity/scratch/intern-sync

# Start Python FastAPI server (serves API + built frontend at http://127.0.0.1:4000)
python3 -m uvicorn main:app --app-dir server --host 127.0.0.1 --port 4000

# Or via npm script
npm start
```
