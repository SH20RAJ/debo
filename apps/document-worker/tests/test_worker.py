"""
Unit and integration test suite for apps/document-worker.
Tests layout parsing, bounding box extraction, security guards, and HTTP contract conformance.
"""

import asyncio
import base64
import sys
from io import BytesIO
from types import ModuleType, SimpleNamespace

import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient
from starlette.datastructures import UploadFile

from app.main import app, read_upload_bounded

TEST_INTERNAL_AUTH_SECRET = "test-document-worker-secret-with-at-least-32-bytes"
from app.parser import DocumentParser, SecurityValidationError, BoundingBox


@pytest.fixture
def client():
    return TestClient(app)


@pytest.fixture
def auth_headers(monkeypatch):
    monkeypatch.setenv("DEBO_INTERNAL_AUTH_SECRET", TEST_INTERNAL_AUTH_SECRET)
    return {"Authorization": f"Bearer {TEST_INTERNAL_AUTH_SECRET}"}


@pytest.fixture
def sample_pdf_bytes():
    return (
        b"%PDF-1.4\n"
        b"1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n"
        b"2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n"
        b"3 0 obj\n<< /Type /Page >>\nendobj\n"
        b"stream\n"
        b"(Debo Research Paper Title) Tj\n"
        b"(Table: Results | Accuracy 99.4%) Tj\n"
        b"(Section 1: Grounded Citations Architecture) Tj\n"
        b"endstream\n"
        b"%%EOF\n"
    )


def test_health_check(client):
    """Liveness probe test."""
    response = client.get("/health")
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "alive"
    assert data["service"] == "document-worker"


def test_readiness_requires_strong_explicit_secret(client, monkeypatch):
    monkeypatch.delenv("DEBO_INTERNAL_AUTH_SECRET", raising=False)
    assert client.get("/ready").status_code == 503

    monkeypatch.setenv("DEBO_INTERNAL_AUTH_SECRET", "too-short")
    assert client.get("/ready").status_code == 503

    monkeypatch.setenv("DEBO_INTERNAL_AUTH_SECRET", TEST_INTERNAL_AUTH_SECRET)
    response = client.get("/ready")
    assert response.status_code == 200
    assert response.json()["status"] == "ready"


def test_unauthenticated_request_rejected(client, monkeypatch):
    """Missing and invalid credentials are rejected when auth is configured."""
    monkeypatch.setenv("DEBO_INTERNAL_AUTH_SECRET", TEST_INTERNAL_AUTH_SECRET)
    resp1 = client.post("/process-document", json={"workspaceId": "ws_123", "sourceId": "src_123"})
    assert resp1.status_code == 401

    resp2 = client.post(
        "/process-document",
        headers={"Authorization": "Bearer wrong-secret"},
        json={"workspaceId": "ws_123", "sourceId": "src_123"},
    )
    assert resp2.status_code == 401


def test_missing_auth_configuration_fails_closed(client, monkeypatch):
    monkeypatch.delenv("DEBO_INTERNAL_AUTH_SECRET", raising=False)
    response = client.post(
        "/process-document",
        headers={"Authorization": "Bearer " + TEST_INTERNAL_AUTH_SECRET},
        json={"workspaceId": "ws_123", "sourceId": "src_123", "content": "dGVzdA=="},
    )
    assert response.status_code == 503


def test_process_document_success(client, auth_headers, sample_pdf_bytes):
    """Verifies document parsing returns Markdown and bounding boxes."""
    b64_content = base64.b64encode(sample_pdf_bytes).decode("ascii")
    payload = {
        "workspaceId": "ws_prod_001",
        "sourceId": "src_paper_001",
        "content": b64_content,
        "fileName": "research.pdf",
        "options": {
            "enableOcr": True,
            "extractTables": True,
            "generateBoundingBoxes": True,
        },
    }

    response = client.post("/process-document", headers=auth_headers, json=payload)
    assert response.status_code == 200
    data = response.json()

    assert data["status"] == "COMPLETED"
    assert data["workspaceId"] == "ws_prod_001"
    assert data["sourceId"] == "src_paper_001"
    assert data["pageCount"] >= 1
    assert "markdown" in data
    assert len(data["chunks"]) > 0

    first_chunk = data["chunks"][0]
    assert "chunkIndex" in first_chunk
    assert "pageNumber" in first_chunk
    assert "boundingBox" in first_chunk
    bbox = first_chunk["boundingBox"]
    assert 0.0 <= bbox["x0"] <= 1.0
    assert 0.0 <= bbox["y0"] <= 1.0
    assert bbox["x1"] >= bbox["x0"]
    assert bbox["y1"] >= bbox["y0"]


def test_process_document_requires_content(client, auth_headers):
    response = client.post(
        "/process-document",
        headers=auth_headers,
        json={"workspaceId": "ws_123", "sourceId": "src_123"},
    )
    assert response.status_code == 400
    assert "synthetic content is never generated" in response.json()["detail"]


def test_process_document_rejects_malformed_base64(client, auth_headers):
    response = client.post(
        "/process-document",
        headers=auth_headers,
        json={
            "workspaceId": "ws_123",
            "sourceId": "src_123",
            "content": "%%%not-base64%%%",
        },
    )
    assert response.status_code == 400


def test_bounded_upload_reader_rejects_oversized_content():
    upload = UploadFile(filename="large.pdf", file=BytesIO(b"123456"))
    with pytest.raises(HTTPException) as exc:
        asyncio.run(read_upload_bounded(upload, max_bytes=5))
    assert exc.value.status_code == 413


def test_process_document_table_detection(client, auth_headers, sample_pdf_bytes):
    """Verifies table extraction flag."""
    b64_content = base64.b64encode(sample_pdf_bytes).decode("ascii")
    payload = {
        "workspaceId": "ws_prod_001",
        "sourceId": "src_table_001",
        "content": b64_content,
        "options": {"extractTables": True},
    }

    response = client.post("/process-document", headers=auth_headers, json=payload)
    assert response.status_code == 200
    chunks = response.json()["chunks"]
    table_chunks = [c for c in chunks if c.get("isTable")]
    assert len(table_chunks) >= 1


def test_jobs_parse_fails_closed_until_real_pipeline_exists(client, auth_headers):
    """Never claim a completed parse or invent artifact URLs without real I/O."""
    job_payload = {
        "jobId": "job_durable_987",
        "workspaceId": "ws_workflows",
        "sourceId": "src_r2_doc",
        "rawFileUrl": "https://r2.debo.life/presigned/download/doc.pdf",
        "storageKey": "workspaces/ws_workflows/sources/src_r2_doc/raw.pdf",
        "options": {
            "enableOcr": True,
            "extractTables": True,
            "generateBoundingBoxes": True,
        },
    }

    response = client.post("/jobs/parse", headers=auth_headers, json=job_payload)
    assert response.status_code == 503
    detail = response.json()["detail"]
    assert detail["code"] == "DOCUMENT_PIPELINE_UNAVAILABLE"
    assert "no document was processed" in detail["message"]
    assert "markdownOutputUrl" not in response.json()
    assert "structuredChunksOutputUrl" not in response.json()


def test_decompression_bomb_and_size_guard():
    """Verifies parser rejects oversized files to defend against DoS."""
    parser = DocumentParser()

    # Empty file
    with pytest.raises(SecurityValidationError, match="empty"):
        parser.validate_file_safety(b"")

    # Exceeding size
    oversized = b"%PDF-" + b"0" * (51 * 1024 * 1024)
    with pytest.raises(SecurityValidationError, match="exceeds limit"):
        parser.validate_file_safety(oversized)


def test_invalid_file_format_guard():
    """Verifies binary garbage is rejected."""
    parser = DocumentParser()
    binary_garbage = b"\x00\xff\xfe\x00\x01\x02\x03\x04" * 10
    with pytest.raises(SecurityValidationError, match="Invalid file format"):
        parser.validate_file_safety(binary_garbage)


def test_docling_conversion_receives_explicit_resource_limits(monkeypatch):
    """Pass the worker's page and byte ceilings into Docling before conversion."""
    calls = {}

    class FakeDocument:
        pages = {1: object()}

        def export_to_markdown(self):
            return "bounded document"

        def iterate_items(self):
            return iter(())

    class FakeDocumentStream:
        def __init__(self, name, stream):
            self.name = name
            self.stream = stream

    class FakeDocumentConverter:
        def convert(self, source, *, max_num_pages, max_file_size):
            calls["max_num_pages"] = max_num_pages
            calls["max_file_size"] = max_file_size
            return SimpleNamespace(document=FakeDocument())

    docling_package = ModuleType("docling")
    docling_package.__path__ = []
    converter_module = ModuleType("docling.document_converter")
    converter_module.DocumentConverter = FakeDocumentConverter
    datamodel_package = ModuleType("docling.datamodel")
    datamodel_package.__path__ = []
    base_models_module = ModuleType("docling.datamodel.base_models")
    base_models_module.DocumentStream = FakeDocumentStream

    docling_package.document_converter = converter_module
    docling_package.datamodel = datamodel_package
    datamodel_package.base_models = base_models_module
    monkeypatch.setitem(sys.modules, "docling", docling_package)
    monkeypatch.setitem(sys.modules, "docling.document_converter", converter_module)
    monkeypatch.setitem(sys.modules, "docling.datamodel", datamodel_package)
    monkeypatch.setitem(sys.modules, "docling.datamodel.base_models", base_models_module)

    result = DocumentParser()._parse_with_docling(b"%PDF-1.4\\n", "bounded.pdf")

    assert result is not None
    assert result.page_count == 1
    assert calls == {
        "max_num_pages": DocumentParser.MAX_PAGES,
        "max_file_size": DocumentParser.MAX_FILE_SIZE_BYTES,
    }

