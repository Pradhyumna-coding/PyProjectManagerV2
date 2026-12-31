# PyProjectManager Backend

PyProjectManager is a FastAPI + SQLite project manager to manage Git repositories, tasks, teams, virtual workspace folders, and GitHub App integration.

# How to run

You need `uv` for managing `pyproject.toml` (or install dependencies manually).
```powershell
uv sync
```

Set your working directory to `backend/`.
Copy `.env.example` to `.env` and configure:
- `SECRET_KEY` (generate with `openssl rand -hex 32`)
- `GITHUB_APP_ID`, `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, `GITHUB_APP_LINK`
- `GITHUB_OAUTH_ENCRYPTION_KEY` (Fernet key)
- `GITHUB_PRIVATE_KEY_PATH` (path to your GitHub App `.pem` file relative to `backend/`)

Configure your GitHub App:
- **Homepage URL**: `http://localhost:5173`
- **Redirect URI**: `http://localhost:8000/github/callback`
- Enable **Request user authorization (OAuth) during installation**

Create/migrate `manager.db`:
```powershell
uv run alembic upgrade head
```

Start the server:
```powershell
uv run uvicorn app.main:app --reload
```

Open http://127.0.0.1:8000/docs

**Clean start:** stop the server, delete `manager.db` and `storage/`, run `uv run alembic upgrade head`, then start the server again.

# Roles & Authentication

- **API Authentication:** JWT Bearer token obtained from `POST /token` or `POST /users/signup` (`Authorization: Bearer <token>`).
- **Git HTTP Authentication:** HTTP Basic Auth (`username` + `password`) for private repositories and pushing.
- **GitHub OAuth State:** Signed JWT stored in a short-lived `HttpOnly`, `SameSite=Lax` cookie (`github_oauth_state`) set by `GET /github/connect` and verified by `GET /github/callback`.
- **Team / Project Roles:**
  - `lead`: full access to manage team, members, project settings, tasks, Git push/pull, and GitHub link/upload/unlink.
  - `contributor`: can push to Git repositories, manage tasks, and fetch/sync linked GitHub repos.
  - `reader`: read-only access to private projects, tasks, and Git pull/clone (no access to GitHub link details).
  - `default`: no project access.
- Missing or invalid credentials return `401`; authenticated users without permission return `403`.

# Rules

- `username`, `email`, team `slug`, and project `slug` must be unique.
- A project must have **either** `owner_user_id` **or** `owner_team_id` (not both, not neither).
- Private projects are only accessible to their owner or members of the owning team; public projects can be read/cloned by anyone, while pushing requires contributor/lead access.
- Users can only update, disable, or edit folders for their own account.
- Only team leads can add/remove members, delete a team/project, or link/upload/unlink GitHub repositories.
- Disabled users cannot log in or access protected endpoints.

# Libraries and packages used
- `uv`: package and environment management
- `fastapi`: API framework
- `pwdlib[argon2]`: password hashing
- `pyjwt[crypto]`: JWT signing/verification (HS256 API tokens + RS256 GitHub App JWT)
- `cryptography`: Fernet encryption for stored GitHub OAuth tokens
- `requests`: GitHub REST API client
- `sqlalchemy`: SQL ORM
- `alembic`: database migrations and schema versioning
- `pygit2`: bare Git repositories, branches, commits, fetch/push, and ahead/behind diffs
- `python-dotenv`: `.env` loading
- `redis`: planned for session/state storage

# Files
- `app/main.py` — FastAPI entry point, CORS middleware, `/health`, `/stats`, and router registration
- `app/api/` — Route handlers (`auth.py`, `users.py`, `teams.py`, `projects.py`, `project_git.py`, `tasks.py`, `git_http.py`, `github_user.py`, `github_project.py`, `dependencies.py`)
- `app/api/dependencymanagers/` — Domain-specific FastAPI dependencies (`UserDependencies.py`, `TeamDependencies.py`, `ProjectDependencies.py`, `TaskDependencies.py`, `GitDependencies.py`, `GithubDependencies.py`)
- `app/core/` — Configuration, environment loading, JWT/Fernet security, and UTC helpers (`config.py`, `security.py`, `util.py`)
- `app/database/` — SQLAlchemy engine/session (`database.py`), DB CRUD managers (`datamanagers/`), ORM models (`dataschemas/`), and Alembic migrations (`dataschemas/migrations/`)
- `app/datamodels/` — Pydantic schemas (`user.py`, `team.py`, `project.py`, `task.py`, `git_models.py`, `github_models.py`)
- `app/git_services/git_service.py` — Bare Git repository helpers via `pygit2`
- `app/github_services/` — GitHub OAuth/API auth (`github_auth.py`), repo metadata/creation (`github_repo_manager.py`), and remote fetch/push/diff helpers (`github_syncer.py`)

## Folder Structure
```text
backend/
├── README.md
├── Planning.md
├── pyproject.toml
├── uv.lock
├── alembic.ini
├── .env
├── .env.example
├── manager.db
├── storage/
│   ├── projects/
│   │   └── <project-slug>.git
│   └── users/
│       └── user_<user_id>.json
└── app/
    ├── main.py
    ├── api/
    │   ├── dependencies.py
    │   ├── auth.py
    │   ├── users.py
    │   ├── teams.py
    │   ├── projects.py
    │   ├── project_git.py
    │   ├── tasks.py
    │   ├── git_http.py
    │   ├── github_user.py
    │   ├── github_project.py
    │   └── dependencymanagers/
    │       ├── UserDependencies.py
    │       ├── TeamDependencies.py
    │       ├── ProjectDependencies.py
    │       ├── TaskDependencies.py
    │       ├── GitDependencies.py
    │       └── GithubDependencies.py
    ├── core/
    │   ├── config.py
    │   ├── security.py
    │   └── util.py
    ├── database/
    │   ├── database.py
    │   ├── datamanagers/
    │   │   ├── UserDBManager.py
    │   │   ├── TeamDBManager.py
    │   │   ├── ProjectDBManager.py
    │   │   ├── TaskDBManager.py
    │   │   └── GithubDBManager.py
    │   └── dataschemas/
    │       ├── base.py
    │       ├── user.py
    │       ├── team.py
    │       ├── project.py
    │       ├── task.py
    │       ├── github.py
    │       └── migrations/
    ├── datamodels/
    │   ├── user.py
    │   ├── team.py
    │   ├── project.py
    │   ├── task.py
    │   ├── git_models.py
    │   └── github_models.py
    ├── git_services/
    │   └── git_service.py
    └── github_services/
        ├── github_auth.py
        ├── github_repo_manager.py
        └── github_syncer.py
```
