import os
from dotenv import load_dotenv
from pydantic import field_validator
from pydantic_settings import BaseSettings

# Load local .env if present (never overrides already-injected process env)
load_dotenv(os.path.join(os.path.abspath(os.path.join(os.path.dirname(__file__), "../..")), ".env"), override=False)


class Settings(BaseSettings):
    PROJECT_NAME: str = "IGRIS Engine"
    API_V1_STR: str = "/api/v1"

    # Database & Redis
    DATABASE_URL: str = os.getenv("DATABASE_URL", "postgresql://postgres:postgres@localhost:5432/igris_quant?schema=public")
    REDIS_URL: str = os.getenv("REDIS_URL", "redis://localhost:6379/0")
    CELERY_BROKER_URL: str = os.getenv("CELERY_BROKER_URL", "redis://localhost:6379/0")
    CELERY_RESULT_BACKEND: str = os.getenv("CELERY_RESULT_BACKEND", "redis://localhost:6379/0")

    # Security — fail fast if missing; no hardcoded secret fallbacks
    ENCRYPTION_KEY: str = os.getenv("ENCRYPTION_KEY", "")
    JWT_SECRET: str = os.getenv("JWT_SECRET", "")
    JWT_ALGORITHM: str = os.getenv("JWT_ALGORITHM", "HS256")

    # Execution & Plugin Safety
    EXECUTION_MODE: str = os.getenv("EXECUTION_MODE", "PAPER")  # PAPER or LIVE
    ENABLE_PLUGIN_INSTALL: bool = os.getenv("ENABLE_PLUGIN_INSTALL", "false").lower() == "true"
    ALLOWED_ORIGINS: str = os.getenv("ALLOWED_ORIGINS", "http://localhost:3000")

    @field_validator("ALLOWED_ORIGINS")
    @classmethod
    def validate_allowed_origins(cls, value: str) -> str:
        origins = [o.strip() for o in value.split(",") if o.strip()]
        if "*" in origins:
            raise ValueError("FATAL: ALLOWED_ORIGINS cannot contain wildcard '*'.")
        return value

    @field_validator("JWT_SECRET")
    @classmethod
    def validate_jwt_secret(cls, value: str) -> str:
        if not value or len(value.strip()) < 16:
            raise ValueError("FATAL: JWT_SECRET environment variable must be set (minimum 16 characters).")
        return value

    @field_validator("ENCRYPTION_KEY")
    @classmethod
    def validate_encryption_key(cls, value: str) -> str:
        if not value or not value.strip():
            raise ValueError("FATAL: ENCRYPTION_KEY environment variable must be set.")
        return value

    class Config:
        case_sensitive = True


settings = Settings()
