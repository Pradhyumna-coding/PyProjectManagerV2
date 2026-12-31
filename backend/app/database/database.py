from sqlalchemy import create_engine
from sqlalchemy import event
from sqlalchemy.orm import sessionmaker

from app.core.config import DATABASE_URL

engine = create_engine(
    url = DATABASE_URL,
    connect_args={"check_same_thread": False},
    echo = False
)

@event.listens_for(engine, "connect")
def set_sqlite_pragma(dbapi_conn, conn_rec):
    cursor = dbapi_conn.cursor()
    cursor.execute("PRAGMA foreign_keys=ON")
    cursor.close()

SessionLocal = sessionmaker(autoflush=False, autocommit=False, bind=engine)


def getDb():
    """Gives the local database session for any database task
    Used mostly as a dependency to inject the database for all required queries

    Returns:
        yields local database session 
        which should be closed later by calling the function again using next()
    """
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
