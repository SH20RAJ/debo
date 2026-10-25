"""
Debo Document Worker Service (apps/document-worker)
FastAPI microservice executing PDF layout parsing, table extraction, and bounding boxes.
Adheres to docs/contracts/document-worker.md and ADR-0011.
"""

from __future__ import annotations

import base64
import binascii
import hmac
import os
from typing import Any, Dict, List, Literal, Optional

from fastapi import Depends, FastAPI, File, Header, HTTPException, UploadFile, status
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from app.parser import DocumentParser, DocumentProcessingError, SecurityValidationError

app = FastAPI(
    title="Debo Document Worker",
    description="Isolated PDF/Document layout parsing, table extraction, and OCR bounding box engine",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
)

MIN_INTERNAL_AUTH_SECRET_BYTES = 32
MAX_INLINE_CONTENT_CHARS = 8 * 1024 * 1024
MAX_UPLOAD_BYTES = DocumentParser.MAX_FILE_SIZE_BYTES


def get_internal_auth_secret() -> Optional[str]:
    """Return a configured strong secret; never fall back to a repository-known value."""
    secret = os.getenv("DEBO_INTERNAL_AUTH_SECRET")
    if not secret or not secret.strip() or len(secret.encode("utf-8")) < MIN_INTERNAL_AUTH_SECRET_BYTES:
        return None
    return secret


def verify_bearer_token(authorization: Optional[str] = Header(None)) -> str:
    """Fail closed unless a strong runtime secret is configured and matches."""
    if not authorization:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing Authorization header",
        )

    parts = authorization.split()
    if len(parts) != 2 or parts[0].lower() != "bearer":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid authorization scheme; Bearer token required",
        )

    secret = get_internal_auth_secret()
    if secret is None:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Internal worker authentication is not configured",
        )

    token = parts[1]
    if not hmac.compare_digest(token.encode("utf-8"), secret.encode("utf-8")):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid internal credentials",
        )
    return token


async def read_upload_bounded(file: UploadFile, max_bytes: int = MAX_UPLOAD_BYTES) -> bytes:
    """Read at most max_bytes + 1 bytes so oversized uploads cannot fill process memory."""
    content = await file.read(max_bytes + 1)
    if len(content) > max_bytes:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=f"Uploaded file exceeds the {max_bytes}-byte limit",
        )
    return content


class ParseOptions(BaseModel):
    enableOcr: bool = True
    extractTables: bool = True
    generateBoundingBoxes: bool = True


class ProcessDocumentRequest(BaseModel):
    workspaceId: str
    sourceId: str
    content: Optional[str] = Field(default=None, max_length=MAX_INLINE_CONTENT_CHARS)
    contentEncoding: Literal["base64", "text"] = "base64"
    fileName: Optional[str] = Field(default="document.pdf", max_length=255)
    options: Optional[ParseOptions] = Field(default_factory=ParseOptions)


class DocumentParseJobRequest(BaseModel):
    jobId: str
    workspaceId: str
    sourceId: str
    rawFileUrl: str
    storageKey: str
    options: Optional[ParseOptions] = Field(default_factory=ParseOptions)


class DocumentParseJobResponse(BaseModel):
    jobId: str
    status: str
    pageCount: int
    processingDurationMs: int
    markdownOutputUrl: Optional[str] = None
    structuredChunksOutputUrl: Optional[str] = None
    errorMessage: Optional[str] = None


@app.get("/health")
def health_check() -> Dict[str, Any]:
    """Liveness probe; readiness is reported separately by /ready."""
    return {
        "status": "alive",
        "service": "document-worker",
        "version": "1.0.0",
    }


@app.get("/ready")
def readiness_check() -> Dict[str, Any]:
    """Readiness requires a strong, explicitly configured internal auth secret."""
    if get_internal_auth_secret() is None:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail={
                "code": "INTERNAL_AUTH_NOT_CONFIGURED",
                "message": "Document worker is not ready: internal authentication is not configured.",
            },
        )
    return {"status": "ready", "service": "document-worker"}


@app.post("/process-document")
async def process_document(
    request: ProcessDocumentRequest,
    _auth: str = Depends(verify_bearer_token),
) -> Dict[str, Any]:
    """
    Parses document content into Markdown and bounding boxes.
    Validates DEBO_INTERNAL_AUTH_SECRET bearer token.
    Guards resource limits, file safety, and format integrity.
    """
    if not request.workspaceId or not request.sourceId:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Missing required workspaceId or sourceId",
        )

    parser = DocumentParser(
        enable_ocr=request.options.enableOcr if request.options else True,
        extract_tables=request.options.extractTables if request.options else True,
    )

    if not request.content:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Document content is required; synthetic content is never generated.",
        )

    if request.contentEncoding == "base64":
        try:
            file_bytes = base64.b64decode(request.content, validate=True)
        except (binascii.Error, ValueError) as exc:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Document content must be valid base64 when contentEncoding is 'base64'.",
            ) from exc
    else:
        file_bytes = request.content.encode("utf-8")

    try:
        result = parser.parse(file_bytes, file_name=request.fileName or "document.pdf")
        return {
            "status": "COMPLETED",
            "workspaceId": request.workspaceId,
            "sourceId": request.sourceId,
            "pageCount": result.page_count,
            "markdown": result.markdown,
            "chunks": [c.to_dict() for c in result.chunks],
            "processingDurationMs": result.processing_duration_ms,
        }
    except SecurityValidationError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Document parsing failed: {str(e)}",
        )


@app.post("/process-file")
async def process_file(
    workspaceId: str,
    sourceId: str,
    file: UploadFile = File(...),
    _auth: str = Depends(verify_bearer_token),
) -> Dict[str, Any]:
    """Uploads and parses a binary document file."""
    if not workspaceId or not sourceId:
        raise HTTPException(status_code=400, detail="Missing workspaceId or sourceId")

    content = await read_upload_bounded(file)
    parser = DocumentParser()

    try:
        result = parser.parse(content, file_name=file.filename or "upload.pdf")
        return {
            "status": "COMPLETED",
            "workspaceId": workspaceId,
            "sourceId": sourceId,
            "fileName": file.filename,
            "pageCount": result.page_count,
            "markdown": result.markdown,
            "chunks": [c.to_dict() for c in result.chunks],
            "processingDurationMs": result.processing_duration_ms,
        }
    except SecurityValidationError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Parsing error: {str(e)}")


@app.post("/jobs/parse", response_model=DocumentParseJobResponse)
def execute_parse_job(
    job: DocumentParseJobRequest,
    _auth: str = Depends(verify_bearer_token),
) -> DocumentParseJobResponse:
    """Fail closed until the real SSRF-safe R2-to-R2 processing pipeline exists."""
    raise HTTPException(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        detail={
            "code": "DOCUMENT_PIPELINE_UNAVAILABLE",
            "message": (
                "R2 download, SSRF-safe URL validation, and derived-artifact persistence "
                "are not implemented; no document was processed."
            ),
        },
    )
