# PyProjectManagerV2

Self-hosted Git project manager with teams, tasks, virtual workspace folders, and **GitHub App integration** (OAuth connect, browse & clone repos, link/upload existing projects, fetch & sync).

## How to Run

Follow `backend/README.md` to set up the backend (including `.env` and GitHub App settings) and `frontend/README.md` to set up the frontend.

Start the backend inside `backend/`:
```powershell
uv run uvicorn app.main:app
```

Open a separate terminal and start the frontend inside `frontend/`:
```powershell
pnpm dev
```
*(You can also use `npm run dev`.)*

Open **http://localhost:5173/** (use `localhost`, not `127.0.0.1`, so GitHub OAuth cookies match the callback URI).
