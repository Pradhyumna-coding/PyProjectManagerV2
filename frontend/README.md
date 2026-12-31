# PyProjectManager Frontend

Frontend web client for **PyProjectManager**, built with React, TypeScript, and Vite using a JetBrains New UI / Islands Dark inspired interface.

# How to run

Set your working directory to `/frontend` and make sure the backend is running on `http://127.0.0.1:8000` (see `../backend/README.md`).

## Using `pnpm` (Recommended)

Install dependencies:
```bash
pnpm install
```

Start the development server:
```bash
pnpm dev
```

Build for production (type-check + Vite bundle):
```bash
pnpm build
```

Preview the production build locally:
```bash
pnpm preview
```

Lint the codebase:
```bash
pnpm lint
```

## Using `npm`

Install dependencies:
```bash
npm install
```

Start the development server:
```bash
npm run dev
```

Build for production (type-check + Vite bundle):
```bash
npm run build
```

Preview the production build locally:
```bash
npm run preview
```

Lint the codebase:
```bash
npm run lint
```

Open http://localhost:5173

# Environment Configuration (Optional)

In local development, Vite proxies `/api/*` requests to `http://127.0.0.1:8000/*` automatically (configured in `vite.config.ts`).

If your backend or Git HTTP server runs at a different URL, create a `.env` file in `/frontend`:
```env
VITE_API_BASE_URL=http://127.0.0.1:8000
VITE_GIT_BASE_URL=http://127.0.0.1:8000
```

# Features & Screens

- **Auth (`/login`, `/signup`):** JWT Bearer token login and account signup with auto-generated usernames.
- **Workspace / Main Screen (`/`, `/projects`):**
  - Filter by `All`, `Linked` (GitHub-linked projects & bookmarks), or `Not linked`.
  - Linked projects display a subtle GitHub icon (and an `Out of sync` / `Diverged` pill only when action is needed).
  - **GitHub Repos Modal:** Browse connected GitHub repositories, filter by visibility or linked status, **Clone** unlinked repos straight into your workspace, bookmark repos to virtual folders, or click linked rows to open the project.
  - **Folder View:** Virtual nested folders synced to `user_<user_id>.json` via `GET`/`PUT /users/{user_id}/folders`. Drag and drop projects to move or hold `Ctrl`/`Alt` to copy links across multiple folders, or use the multi-folder link modal. Unlinking and deleting folders require confirmation.
  - **List View:** Visibility filter (`Private` / `Public`), sorting (`Updated`, `Created`, `Name`, ascending/descending), and created/updated timestamps.
- **Project IDE Window (`/projects/{projectSlug}`):**
  - 3-pane IDE layout with collapsible **Files**, **Branches**, **GitHub** (hidden for `reader`; contributors can view status and fetch/sync; leads can also link existing repos, upload to GitHub, and unlink in Danger Zone with confirmation), **Project Info** (read-only), **Project Settings** (confirmation prompts for default branch change, visibility toggle in Danger zone, and deletion), and **Project Tasks**.
  - Lazy single-layer Git directory tree (all folders start collapsed; contents load on expand).
  - Multi-tab code viewer with Darcula syntax highlighting, line numbers, Raw/Copy actions, and rendered Markdown preview toggle.
  - Inline task **Status** and **Priority** (`High` / `Medium` / `Low`) editing and filtering.
  - Copyable HTTP `git clone` command popover.
- **My Tasks (`/tasks`):** Cross-project task list with status/priority/created-by-me filters, inline dropdown editing, and click-to-edit modal.
- **Teams (`/teams`, `/teams/{teamSlug}`):** Create/delete teams, responsive member and team project grids, role management, and username search when adding members.
- **User Profile (`/users/{username}`):** Public user info page with profile details, email, and join date.
- **Settings (`/settings`):** Update profile, change password, disable account, and **Integrations** (connect, reconnect, browse repos, and disconnect GitHub App with confirmation).
- **Quick Jump (`Ctrl+K`):** Keyboard command palette across projects, GitHub links, teams, and views.

# Keyboard Shortcuts

- `Ctrl+K` — Open Quick Jump command palette
- `Ctrl+B` — Toggle left tool window (inside Project Window)
- `Alt+T` — Toggle Project Tasks panel (inside Project Window)
- `Esc` — Close open modal, dropdown, or command palette

# Libraries and packages used

- `react` & `react-dom` : UI library
- `vite` : Dev server, proxy, and build tool
- `typescript` : Static typing
- `react-router-dom` : Client-side routing
- `axios` : HTTP client with Bearer JWT interceptor
- `@tanstack/react-query` : Server-state caching and optimistic updates
- `lucide-react` : Crisp outline icons
- `highlight.js` : Syntax highlighting (Darcula-style theme)
- `react-markdown` & `remark-gfm` : Rendered Markdown preview for `.md` files
- `oxlint` : Fast linter

# Folder Structure

```text
frontend/
├── index.html
├── package.json
├── pnpm-lock.yaml
├── vite.config.ts
├── tsconfig.json
└── src/
    ├── main.tsx
    ├── App.tsx
    ├── styles/
    │   ├── tokens.css          # JetBrains New UI dark palette & spacing tokens
    │   ├── reset.css           # Base resets, scrollbars, syntax highlight theme
    │   └── layout.css          # IDE shell, toolbar, stripes, islands, modals
    ├── api/                    # Typed Axios API modules (one per backend router)
    │   ├── client.ts
    │   ├── auth.ts
    │   ├── system.ts
    │   ├── users.ts
    │   ├── folders.ts
    │   ├── teams.ts
    │   ├── projects.ts
    │   ├── git.ts
    │   ├── tasks.ts
    │   └── github.ts           # GitHub App OAuth, repo browsing, clone, link, upload, sync, unlink
    ├── types/                  # TypeScript mirrors of backend Pydantic models
    ├── context/
    │   ├── AuthContext.tsx
    │   └── ToastContext.tsx
    ├── hooks/
    │   ├── useFolders.ts
    │   └── useUsersCache.ts
    ├── utils/
    │   ├── folderTree.ts
    │   ├── format.ts
    │   ├── language.ts
    │   ├── slug.ts
    │   └── time.ts
    ├── components/
    │   ├── ui/                 # Avatar, ConfirmModal, Dropdown, GitHubIcon, Modal
    │   └── ide/                # AppShell, CommandPalette, StatusBar
    └── features/
        ├── auth/               # LoginPage, SignupPage
        ├── workspace/          # WorkspacePage, GitHubReposModal, folder & project modals
        ├── project/            # ProjectWindowPage, ProjectGitHubPane, RepoFileTree, CodeViewer, TasksPane
        ├── tasks/              # MyTasksPage, taskOptions
        ├── teams/              # TeamsPage
        ├── users/              # UserProfilePage
        └── settings/           # SettingsPage
```
