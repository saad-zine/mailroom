"""Run the schema against the configured Postgres database."""
import sys

sys.path.insert(0, r"C:\Users\zines\projects\mailroom\backend")

from dotenv import load_dotenv

load_dotenv(r"C:\Users\zines\projects\mailroom\backend\.env")

from app.config import settings
from app.db import init_db, use_postgres

print("postgres:", use_postgres(), "| auth:", settings.auth_enabled,
      "| gmail oauth:", settings.gmail_oauth_configured)
if not use_postgres():
    raise SystemExit("DATABASE_URL is not a Postgres URL")
init_db()
print("schema applied")
