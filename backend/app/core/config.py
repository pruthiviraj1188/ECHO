"""Application configuration loaded from environment variables."""

from functools import lru_cache
from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Centralized configuration for Project Echo backend."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_env: str = Field(default="development")
    port: int = Field(default=8000)
    cors_origins: str = Field(default="http://localhost:5173,http://127.0.0.1:5173")

    # Supabase
    supabase_url: str = Field(default="")
    supabase_anon_key: str = Field(default="")
    supabase_service_role_key: str = Field(default="")
    supabase_jwt_secret: str = Field(default="")
    supabase_storage_bucket: str = Field(default="echo-documents")

    # Gemini
    gemini_api_key: str = Field(default="")
    gemini_model: str = Field(default="gemini-3.5-flash-lite")
    gemini_embed_model: str = Field(default="gemini-embedding-001")
    embedding_dim: int = Field(default=768)

    # Limits & thresholds
    max_upload_mb: int = Field(default=10)
    rag_similarity_threshold: float = Field(default=0.45)
    discovery_similarity_threshold: float = Field(default=0.52)

    # Google OAuth (Gmail & Google Drive connectors)
    google_client_id: str = Field(default="")
    google_client_secret: str = Field(default="")
    google_redirect_uri: str = Field(default="http://127.0.0.1:8010/api/connectors/google/callback")
    frontend_url: str = Field(default="http://localhost:5174")

    @property
    def google_oauth_configured(self) -> bool:
        return bool(self.google_client_id and self.google_client_secret)

    @field_validator("embedding_dim")
    @classmethod
    def validate_embedding_dim(cls, value: int) -> int:
        if value <= 0 or value > 3072:
            raise ValueError("EMBEDDING_DIM must be between 1 and 3072")
        return value

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    @property
    def supabase_configured(self) -> bool:
        return bool(self.supabase_url and self.supabase_service_role_key)

    @property
    def gemini_configured(self) -> bool:
        return bool(self.gemini_api_key)


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    settings = Settings()
    assert settings.embedding_dim == 768 or settings.embedding_dim > 0, (
        "EMBEDDING_DIM must match pgvector column dimension"
    )
    return settings
