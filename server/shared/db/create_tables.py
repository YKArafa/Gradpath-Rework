import sys
import logging
from sqlalchemy import inspect
from server.shared.db.database import engine, Base
from server.shared.db.models import (
    Institute,
    User,
    Student,
    Transcript,
    Course,
    Degree,
    Major,
)

logging.basicConfig(level=logging.INFO, format="%(asctime)s - %(levelname)s - %(message)s")
logger = logging.getLogger(__name__)


def create_all_tables():
    logger.info("Connecting to Neon PostgreSQL database and creating tables...")
    Base.metadata.create_all(bind=engine)
    logger.info("Tables created successfully!")

    # Verify existing tables
    inspector = inspect(engine)
    created_tables = inspector.get_table_names()
    logger.info("Tables currently in database: %s", created_tables)

    for table_name in created_tables:
        columns = inspector.get_columns(table_name)
        col_names = [f"{col['name']} ({col['type']})" for col in columns]
        logger.info(f"Table '{table_name}' columns: {', '.join(col_names)}")


if __name__ == "__main__":
    create_all_tables()

