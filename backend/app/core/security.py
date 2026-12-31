import uuid
from datetime import timedelta, datetime, timezone
import jwt
from pwdlib import PasswordHash
from pydantic import BaseModel
from cryptography.fernet import Fernet
import time

from app.core.config import (
    SECRET_KEY,
    HASHING_ALGORITHM,
    GITHUB_OAUTH_ENCRYPTION_KEY,
    GITHUB_CLIENT_ID, GITHUB_APP_PRIVATE_KEY,
)

password_hash = PasswordHash.recommended()

def verifyPassword(plainPassword, hashedPassword):
    """Verifies that given password is same as the given hashedPassword
    
    Args:
        plainPassword : Unhashed Password from the user
        hashedPassword : Hashed password stored in the database
        
    Returns:
        If the passwords are same applying the HASHING_ALGORITHM and SECRET_KEY
    """
    return password_hash.verify(plainPassword, hashedPassword)

def hashPassword(plainPassword):
    """Hashes given palin password
    
    Args:
        plainPassword : Unhashed Password
        
    Returns:
        Hashed password    
    """
    return password_hash.hash(plainPassword)


# JWT Token
class Token(BaseModel):
    access_token : str
    token_type : str

class TokenData(BaseModel):
    user_id : str | None = None

def createAccessToken(
        data:dict,
        expires_delta:timedelta = timedelta(minutes=30)
    ):
    """Creates JWT access token for stateless access

    Args:
        data: The data to be encoded in the token along with expiration time
        expires_delta : Time after which token expires

    Returns:
        Encoded JWT Token which uses given data, expiring time along with `SECRET_KEY`, `HASHING_ALGORITHM`
    """
    to_encode = data.copy()
    to_encode.update({"exp": datetime.now(timezone.utc) + expires_delta})

    return jwt.encode(to_encode, key=SECRET_KEY, algorithm=HASHING_ALGORITHM)

def generateGithubAppJwt():
    """Generate a specific JWT token required by GitHub for uninstalling an app.\n
    The format is as per specified in GitHub docs

    Returns:
        A str JWT token signed with this app's private key and encrypted with RS256
    """
    now = int(time.time())
    to_encode = {
        "iat" : now-60,
        "exp" : now + 540, # To manage clock difference
        "iss": GITHUB_CLIENT_ID
    }

    return jwt.encode(to_encode, key=GITHUB_APP_PRIVATE_KEY, algorithm="RS256")

def decodeAccessToken(token):
    """Decodes given JWT token
    
    Args:
        token : token in the header
    
    Returns:
        The data in the JWT token using `SECRET_KEY` and `HASHING_ALGORITHM`
    """
    return jwt.decode(token, SECRET_KEY, algorithms=[HASHING_ALGORITHM])

def createUUID():
    """Generates a random UUID to be used as ID in Database
    
    Returns:
        Randomly Generated UUID using `uuidv4`
    """
    return str(uuid.uuid4())

# Encryption
fernetEncrypter = Fernet(GITHUB_OAUTH_ENCRYPTION_KEY)

def encrypt(s:str):
    return fernetEncrypter.encrypt(bytes(s,"utf-8")).decode("utf-8")
def decrypt(s:str):
    return fernetEncrypter.decrypt(s).decode("utf-8")
