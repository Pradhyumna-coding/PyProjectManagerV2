import uuid

from fastapi import Depends, HTTPException
from fastapi.security import OAuth2PasswordBearer
from jwt import ExpiredSignatureError, InvalidTokenError
from starlette import status
from typing import Annotated

from app.api.dependencies import (
    DatabaseDependence,
)
from app.core.security import verifyPassword, decodeAccessToken, TokenData
from app.database.datamanagers.UserDBManager import (
    getUserByName,
    getUserHashedPassword,
    getUserById,
)
from app.datamodels.user import User


def authenticateUser(db, username, password):
    """Authenticates user with username and password
    If the user is disabled or does not exist it returns False

    Args:
        username : username of the user
        password : password entered by the user
        db : Injected Database

    Returns:
        UserInternal of the user if user exists, is active and the password is correct else returns False

    """
    user = getUserByName(db, username)
    if user is None or user.disabled:
        verifyPassword(password,"") # Run password hashing even if it is wrong to prevent Timing Attacks
        return False

    hashedPassword = getUserHashedPassword(db, user.user_id)
    if not verifyPassword(password, hashedPassword):
        return False

    return user


oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/token")


def getCurrentUser(token:Annotated[str, Depends(oauth2_scheme)],
                   db:DatabaseDependence):
    """Function to get the user who sent the request from JWT token

    Args:
        token : Token sent in the request header
        db : Injected Database

    Returns:
        User model of the user from database if they exist and the token is valid

    Raises:
        HTTPException : With 401 UNAUTHORIZED error
            if token cannot be decoded, the user_id is invalid, user_id or the user does not exist.
        HTTPException : With 401 UNAUTHORIZED error - "Expired Token" if the token has expired.
    """
    credentialException = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Could not validate credential",
        headers= {'WWW-Authenticate':"Bearer"}
    )


    try:
        data = decodeAccessToken(token)
        user_id =  data.get("sub") # sub stores the user_id, as per standard practice
        data.get("exp")

        if user_id is None:  # We do not need to check exp time as it is managed by jwt.decode()
            raise credentialException

        user_id = str(uuid.UUID(user_id))

        tokenData = TokenData(user_id=user_id)
    except ExpiredSignatureError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Expired Token",
            headers={"WWW-Authenticate": "Bearer"},
        )
    except (InvalidTokenError, ValueError): #If jwt is not able to decode token it will raise this error
        # We raise a more understandable error else it would just be a server error, it also makes sure our server does not crash
        raise credentialException

    #Check user actually exists in our database
    user = getUserById(db, tokenData.user_id)

    if (user is None) or user.disabled:
        raise credentialException

    return user


CurrentUserDependence = Annotated[User, Depends(getCurrentUser)]
"""Dependency Injection for injection the User from OAuth2 token"""

def getCurrentActiveUser(user:CurrentUserDependence):
    """Function to get the user who sent the request from JWT token adn making sure he is active
    Uses getCurrentUser but just makes sure user is not disabled

    Args:
        user : User injected by getCurrentUser

    Returns:
        The same user if he is not disabled

    Raises:
        HTTPException : With 400 error code, if the user is disabled

    """
    if user.disabled:
        raise HTTPException(status_code=400, detail="Inactive User")
    return user


CurrentActiveUserDependence = Annotated[User,Depends(getCurrentActiveUser)]
"""Dependency Injection for injection the User from OAuth2 token only if he is active"""