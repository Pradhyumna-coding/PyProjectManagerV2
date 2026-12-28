import os
from datetime import datetime, timezone
from pathlib import Path

from dotenv import load_dotenv


def ensure_utc(dt: datetime|None) -> datetime|None:
    """Makes sure all datetime used is in UTC timezone
    
    Args:
        dt : Datetime object

    Returns: 
        The same dt object making sure it is in UTC timezone if timezone does not exist
    """
    if not dt:
        return None

    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt

load_dotenv() # Load the variables from .env file

SECRET_KEY = os.getenv("SECRET_KEY")
"""Secret Key for hashing password loaded from .env file"""
HASHING_ALGORITHM = "HS256"
"""Hashing Algorithm for password hashing"""
ACCESS_TOKEN_EXPIRE_TIME = 30
"""Time for which the access token remains active"""

# Frontend
FRONTEND_BASE_URL = "http://localhost:5173"

# Database
DATABASE_URL = "sqlite:///./manager.db"

# Folders
BASE_FOLDER:Path = Path(__file__).resolve().parents[2]
STORAGE_FOLDER:Path = BASE_FOLDER / "storage"
BASE_USERS_FOLDER:Path = STORAGE_FOLDER / "users"
BASE_PROJECTS_FOLDER:Path = STORAGE_FOLDER / "projects"

BASE_USERS_FOLDER.mkdir(parents=True, exist_ok=True)
BASE_PROJECTS_FOLDER.mkdir(parents=True, exist_ok=True)

# Github
GITHUB_APP_ID = os.getenv("GITHUB_APP_ID")
GITHUB_CLIENT_ID = os.getenv("GITHUB_CLIENT_ID")
GITHUB_CLIENT_SECRET = os.getenv("GITHUB_CLIENT_SECRET")
GITHUB_APP_LINK = os.getenv("GITHUB_APP_LINK")
GITHUB_OAUTH_ENCRYPTION_KEY = os.getenv("GITHUB_OAUTH_ENCRYPTION_KEY")
GITHUB_PRIVATE_KEY_PATH = os.getenv("GITHUB_PRIVATE_KEY_PATH")
GITHUB_APP_PRIVATE_KEY = (BASE_FOLDER / GITHUB_PRIVATE_KEY_PATH).read_text()