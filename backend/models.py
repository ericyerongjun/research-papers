from pydantic import BaseModel, Field
from typing import Optional, List, Any
from datetime import datetime


class TagOut(BaseModel):
    id: int
    name: str
    source: str
    color: Optional[str] = None


class NoteOut(BaseModel):
    id: int
    paper_id: int
    content: str
    highlight_text: Optional[str] = None
    page_number: Optional[int] = None
    created_at: str


class PaperOut(BaseModel):
    id: int
    title: str
    authors: List[Any] = []
    year: Optional[int] = None
    venue: Optional[str] = None
    abstract: Optional[str] = None
    pdf_path: Optional[str] = None
    arxiv_id: Optional[str] = None
    doi: Optional[str] = None
    added_at: str
    read_status: str = "unread"
    citation_count: int = 0
    starred: bool = False
    categorization_status: str = "pending"
    tags: List[TagOut] = []


class PaperDetailOut(PaperOut):
    notes: List[NoteOut] = []
    explanation: Optional[str] = None
    explanation_status: str = "pending"


class ArxivIngest(BaseModel):
    arxiv_id: str


class DOIIngest(BaseModel):
    doi: str


class PaperUpdate(BaseModel):
    title: Optional[str] = None
    read_status: Optional[str] = None
    starred: Optional[bool] = None
    year: Optional[int] = None
    venue: Optional[str] = None
    abstract: Optional[str] = None
    citation_count: Optional[int] = None


class NoteCreate(BaseModel):
    content: str
    highlight_text: Optional[str] = None
    page_number: Optional[int] = None


class NoteUpdate(BaseModel):
    content: str
    highlight_text: Optional[str] = None
    page_number: Optional[int] = None


class TagCreate(BaseModel):
    name: str
    color: Optional[str] = None


class TagAssign(BaseModel):
    tag_id: int


class CollectionCreate(BaseModel):
    name: str
    description: Optional[str] = None


class CollectionUpdate(BaseModel):
    name: str
    description: Optional[str] = None


class CollectionAddPaper(BaseModel):
    paper_id: int


class SemanticSearchRequest(BaseModel):
    query: str
    limit: int = 10


class PaperListResponse(BaseModel):
    papers: List[PaperOut]
    total: int


class GraphResponse(BaseModel):
    nodes: List[dict]
    edges: List[dict]


class StatsResponse(BaseModel):
    total_papers: int
    read_count: int
    papers_this_week: int
    topic_distribution: List[dict]
    tag_cloud: List[dict]
    reading_list: List[dict]
    recent_papers: List[dict]
