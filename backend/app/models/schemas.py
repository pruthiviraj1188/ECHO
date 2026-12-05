"""Pydantic schemas for structured extraction, RAG, discoveries, and API payloads."""

from typing import Literal
from pydantic import BaseModel, Field


class ExtractedDecision(BaseModel):
    decision: str
    rationale: str = ""
    date: str | None = None
    people: list[str] = Field(default_factory=list)
    source: str = ""


class ExtractedProblem(BaseModel):
    description: str
    symptoms: str = ""
    root_cause: str = ""
    solution: str = ""
    status: Literal["open", "resolved", "mitigated"] = "open"
    source: str = ""


class ExtractedEvent(BaseModel):
    what_happened: str
    date: str | None = None
    source: str = ""


class ExtractedEntity(BaseModel):
    name: str
    entity_type: Literal["person", "system", "project", "technology", "other"] = "other"
    related_to: str | None = None
    relationship: str | None = None


class ExtractedFact(BaseModel):
    subject: str
    predicate: str
    object_value: str
    statement: str
    date: str | None = None
    source: str = ""


class DocumentExtractionResult(BaseModel):
    summary: str
    project: str | None = None
    document_date: str | None = None
    decisions: list[ExtractedDecision] = Field(default_factory=list)
    problems: list[ExtractedProblem] = Field(default_factory=list)
    events: list[ExtractedEvent] = Field(default_factory=list)
    entities: list[ExtractedEntity] = Field(default_factory=list)
    facts: list[ExtractedFact] = Field(default_factory=list)


class DiscoveryJudgment(BaseModel):
    is_relevant: bool
    relevance_score: float = Field(ge=0.0, le=1.0)
    historical_solution: str
    explanation: str
    differences: str


class ConflictJudgment(BaseModel):
    is_conflict: bool
    conflict_summary: str = ""


class PasteKnowledgeRequest(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    project_name: str | None = Field(default=None, max_length=120)
    document_date: str | None = None
    visibility: Literal["organization", "admins_only"] = "organization"
    text: str = Field(min_length=10)


class AskRequest(BaseModel):
    question: str = Field(min_length=2, max_length=2000)
    conversation_id: str | None = None
    project_id: str | None = None
    document_id: str | None = None


class ManualDiscoveryRequest(BaseModel):
    problem_description: str = Field(min_length=10, max_length=2000)


class DiscoveryFeedbackRequest(BaseModel):
    feedback: Literal["useful", "not_relevant"]
    status: Literal["new", "reviewed", "dismissed"] | None = None
