from datetime import datetime, timezone

from sqlalchemy import select, update, insert
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.security import hashPassword
from app.database.dataschemas.user import User as UserDb
from app.datamodels.user import User as UserPydantic, UserSignUp, UserModify


def getUserById(db:Session, user_id:str):
    """Gives Datamodels.user.User from database matching given user id

    Args:
        db : Database Session
        user_id: User Id to be searched

    Returns:
        Datamodels.user.User of the user in database
    """
    stmt = select(UserDb).where(UserDb.user_id == user_id)
    userDb = db.scalar(stmt)
    if not userDb:
        return None

    user = UserPydantic.model_validate(userDb)

    return user


def getUserByName(db:Session, username:str):
    """Gives Datamodels.user.User from database matching given username

    Args:
        db : Database Session
        username: Username to be searched

    Returns:
        Datamodels.user.User of the user in database
    """
    stmt = select(UserDb).where(UserDb.username == username)
    userDb = db.scalar(stmt)
    if not userDb:
        return None

    user = UserPydantic.model_validate(userDb)

    return user


def getUserHashedPassword(db:Session, userId:str):
    """Returns Hashed password of the user stored in database

    Args:
        db : Database Session
        userId : User Id of the user whose password needs to be checked

    Returns:
        Hashed Password as a string
    """

    stmt = select(UserDb.hashed_password).where(UserDb.user_id==userId)
    hashedPassword = db.scalar(stmt)

    return hashedPassword


def changeUserPassword(db:Session, userId:str, newPassword:str):
    stmt = (update(UserDb)
        .where(UserDb.user_id==userId)
        .values(hashed_password = hashPassword(newPassword)))
    db.execute(stmt)
    db.commit()


def getUsers(
    db:Session,
    username :str|None,
    email : str|None,
    fullname : str|None,
    n : int
    ):
    """Returns a list of User models applying given filters

    Args:
        db: Database Session,
        username : filter based on username
        email : filter based on email
        fullname : filter based on fullname
        n : Max numbers of rows to return

    Returns:
        List of Datamodels.user.User models after applying given filters and None if nothing was found
    """

    stmt = select(UserDb)

    if username:
        stmt = stmt.where(UserDb.username.ilike(f"{username}%"))
    if email:
        stmt = stmt.where(UserDb.email.ilike(f"{email}%"))
    if fullname:
        stmt = stmt.where(UserDb.fullname.ilike(f"{fullname}%"))

    users = db.scalars(stmt.limit(n)).all()

    return [UserPydantic.model_validate(user) for user in users]


def createUser(db:Session, user:UserSignUp):
    """Creates new account for user in database

    Checking that user does not exist has ot be done before

    Args:
        db : Database Session
        user : UserSignUp model containing all details of the user along with password

    Returns:
        Datamodels.user.User model form of the user if created successfully
    """


    insertValues = user.model_dump(exclude=["password"])
    insertValues["hashed_password"] = hashPassword(user.password) # Hash the password and store
    insertValues["created_at"] = datetime.now(timezone.utc)

    try:
        stmt = insert(UserDb).values(**insertValues)

        db.execute(stmt)
        db.commit()
    except IntegrityError:
        db.rollback()
        raise

    return UserPydantic(**insertValues)


def modifyUser(db:Session, currentUser:UserPydantic, modifiedUser:UserModify):
    """Modify given user details

    Args:
        db : Database Session
        currentUser : User model containing user_id on which update happens
        modifiedUser : UserModify containing the fields to update and None if they are not to be modified

    Returns:
        Datamodels.user.User model containing updated user
    """

    updateValues =  modifiedUser.model_dump(exclude_none=True)
    if not updateValues:
        return currentUser

    try:
        stmt = (update(UserDb).where(UserDb.user_id == currentUser.user_id)
                .values(**updateValues).returning(UserDb))
        updatedUser = db.scalar(stmt)
        db.commit()
    except IntegrityError:
        db.rollback()
        raise

    return UserPydantic.model_validate(updatedUser)


def disableUser(db:Session, currentUser:UserPydantic,):
    """Disable given user

    Args:
        db : Database Session
        currentUser : User model containing user_id which has to be disabled
    """
    stmt = (update(UserDb).where(UserDb.user_id == currentUser.user_id)
                .values({"disabled":True}).returning(UserDb))
    db.scalar(stmt)
    db.commit()
