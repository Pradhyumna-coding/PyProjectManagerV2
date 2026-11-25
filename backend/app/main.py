from fastapi import FastAPI
from app.api.auth import router as auth_router
from app.api.users import router as users_router
# from app.api.teams import router as teams_router
# from app.api.projects import router as projects_router
from app.api.git_http import router as git_router

app = FastAPI()

app.include_router(auth_router)
app.include_router(users_router)
# app.include_router(teams_router)
# app.include_router(projects_router)
app.include_router(git_router)