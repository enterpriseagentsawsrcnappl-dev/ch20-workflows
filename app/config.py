"""Runtime settings, read from environment variables (12-factor)."""

from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="WORKFLOW_", extra="ignore")

    database_url: str | None = None          # None: in-memory store (tests, local demo)
    model_provider: str = "offline"          # "offline" or "bedrock"
    bedrock_model_id: str = "anthropic.claude-3-5-haiku-20241022-v1:0"
    aws_region: str = "us-east-1"
    approval_ttl_minutes: int = 1440         # an approval older than this is expired and the run compensated
    allow_fault_injection: bool = True       # demo switch: run input "simulate_failure" makes a named step fail


@lru_cache
def get_settings() -> Settings:
    return Settings()
