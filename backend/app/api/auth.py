import json
from datetime import timedelta

from fastapi import APIRouter, Body, HTTPException
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy.exc import IntegrityError

from app.api.dependencymanagers.UserDependencies import authenticateUser
from starlette import status

from app.database.datamanagers.UserDBManager import createUser, getUserByName
from app.datamodels.user import UserSignUp
from app.api.dependencies import *
from app.core.config import ACCESS_TOKEN_EXPIRE_TIME, BASE_USERS_FOLDER
from app.core.security import createAccessToken, Token

router = APIRouter(tags=['auth'])
        

@router.post("/token")
def getAccessToken(
    formData:Annotated[OAuth2PasswordRequestForm, Depends()],
    db:DatabaseDependence
    ):
    """Creates a login token for the user 
    
    Args:
        formData : Dependency Injection of the Form data passed over header
        db: Injected database

    Returns:
        Token with the access token created and bearer as token type as this uses JWT which is stateless

    Raises:
        HTTPException:  With 401 UNAUTHORIZED Error if the user does not exist on the database
    """
    user = authenticateUser(db, formData.username, formData.password)

    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid username or password",
            headers={"WWW-Authenticate":"Bearer"}
        )
    accessToken = createAccessToken(
        {"sub":str(user.user_id)},timedelta(minutes=ACCESS_TOKEN_EXPIRE_TIME) 
    )

    return Token(access_token=accessToken, token_type="bearer")


@router.post("/users/signup", response_model_exclude=["password"]
             ,status_code=status.HTTP_201_CREATED)
def signUp(user:Annotated[UserSignUp, Body()], 
           db:DatabaseDependence):
    """Signs Up the user
    
    Args:
        user: All details of the user including username and password
        db : Injected Database

    Returns:
        Login token for the user. This makes sure the user need not login again after signing up
    """

    #TODO : Accept username and password separately using OAuth2PasswordRequestForm

    
    # Make sure the user does not exist using username as usedId will be newly created
    existingUser = getUserByName(db, user.username)
    if existingUser:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="User already exists"
        )

    # Make sure username is not me as it is reserved
    if user.username == "me":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="me is reserved for getting current user"
        )

    try:
        createdUser = createUser(db, user)
    except IntegrityError:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Details already exist in database"
        )

    # Create the json file that stores the folder structure of the user
    userFilePath = BASE_USERS_FOLDER / f"user_{createdUser.user_id}.json"
    structure = {
        "root" : {
            "id" : "root",
            "name" : "Workspace",
            "items" : [],
            "folders" : []
        }
    }
    with open(userFilePath, "w", encoding="utf-8") as file:
        json.dump(structure, file) 

    accessToken = createAccessToken(
        {"sub":createdUser.user_id},timedelta(minutes=ACCESS_TOKEN_EXPIRE_TIME) 
    )

    return Token(access_token=accessToken, token_type="bearer")

    

