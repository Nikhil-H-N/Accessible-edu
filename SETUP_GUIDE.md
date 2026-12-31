# VidyaBridge AI — Teammate Setup Guide

Welcome to **VidyaBridge AI** (`Accessible-edu`), an accessible bilingual (English + Kannada) study workspace, AI tutor, diagnostic quizzer, and exam coach.

---

## Prerequisites

- **OS:** Windows 10 or Windows 11
- **Python 3.12** installed from [python.org](https://www.python.org/downloads/)
  - During installation, make sure **"Add Python to PATH"** is checked.
- **Node.js is NOT required** to run the app—the frontend (`frontend/dist/`) is already pre-built.

---

## Step 1 — Unzip the Package

Extract `VidyaBridge-AI.zip` to a simple folder path with no spaces if possible, for example:

```text
C:\Accessible-edu
```

---

## Step 2 — Configure `backend\.env`

1. Open the `backend` folder (`C:\Accessible-edu\backend`).
2. Copy `.env.example` and rename the copy to `.env`.
   *(In PowerShell from `C:\Accessible-edu`: `Copy-Item backend\.env.example backend\.env`)*
3. Open `backend\.env` in Notepad or VS Code and fill in your API keys:
   - `GEMINI_API_KEY=` — Your Google Gemini API key (or run `configure-gemini.cmd` in the project root).
   - `YOUTUBE_API_KEY=` — Your own **YouTube Data API v3** key (see instructions below).
   - `SECRET_KEY=` — Generate your own key with `python -c "import secrets; print(secrets.token_hex(32))"` and paste the output.
   - Leave `GEMINI_MODEL`, `GEMINI_EMBEDDING_MODEL`, `DATABASE_URL`, and `FRONTEND_URL` as they are.

> **Important:** Never commit `backend\.env` or share your personal API keys on GitHub.

### How to Generate Your Own Free YouTube Data API v3 Key

Each teammate should create their own free YouTube API key so everyone doesn't hit the same daily free-tier quota:

1. Go to **Google Cloud Console** (`https://console.cloud.google.com/`) and sign in with a Google account.
2. Click the project dropdown at the top → **New Project** → name it (e.g., `VidyaBridge`) → **Create** and select it.
3. Open the navigation menu (**☰**) → **APIs & Services** → **Library**.
4. Search for **`YouTube Data API v3`**, open it, and click **Enable**.
5. Go to **APIs & Services** → **Credentials** → click **+ Create Credentials** → **API key**.
6. Copy the generated key and paste it after `YOUTUBE_API_KEY=` in `backend\.env`.
7. *(Optional security tip)* Click **Edit API key** → under **API restrictions**, select **Restrict key** → choose **YouTube Data API v3** → **Save**.

---

## Step 3 — First-Time Setup & Start

`start.cmd` automatically handles the entire first-time setup:
- Creates `backend\.venv`
- Installs Python dependencies from `backend\requirements.txt`
- Runs database migrations (`alembic upgrade head`)
- Starts the backend + pre-built frontend server

Just **double-click `start.cmd`** in the project root (`C:\Accessible-edu\start.cmd`).

> The first launch takes 1–2 minutes while Python packages are installed. Subsequent launches start in a few seconds.

---

## Step 4 — Open the App

Once the terminal prints:

```text
Open http://127.0.0.1:8739
```

Open **`http://127.0.0.1:8739`** in your browser (Chrome or Edge recommended for speech/dictation features).

> **Keep the terminal window open** while using the app. Closing it stops the server.

---

## Troubleshooting

- **Port `8739` is already in use:**
  Another instance of VidyaBridge AI (or another process) is already running on port `8739`. Close any old `start.cmd` terminal window, or find and stop the process in PowerShell:
  ```powershell
  Get-NetTCPConnection -LocalPort 8739 | Select-Object OwningProcess
  ```
- **Missing `.env` / AI or YouTube quota errors:**
  Confirm `backend\.env` exists (not just `.env.example`), contains valid `GEMINI_API_KEY` and `YOUTUBE_API_KEY` values, and restart `start.cmd` after editing `.env`.
- **`python` is not recognized / not found in PATH:**
  Reinstall Python 3.12 and check **"Add Python to PATH"** during setup, then open a fresh terminal or double-click `start.cmd` again.
- **Testing on a phone over Wi-Fi / mobile hotspot:**
  By default, the server binds to `127.0.0.1` (local-only). To access it from another device on the same network, run from PowerShell inside `C:\Accessible-edu\backend`:
  ```powershell
  $env:HOST = "0.0.0.0"
  .\.venv\Scripts\python.exe serve.py
  ```
  Then open `http://<YOUR-PC-LOCAL-IP>:8739` on your phone.
