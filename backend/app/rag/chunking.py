import re
from html.parser import HTMLParser
from io import BytesIO
from pathlib import PurePath

from pypdf import PdfReader


class DocumentParseError(ValueError):
    pass


class _VisibleTextParser(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.parts: list[str] = []
        self._ignored_tags: list[str] = []

    def handle_starttag(self, tag: str, attrs):
        if tag in {"script", "style"}:
            self._ignored_tags.append(tag)

    def handle_endtag(self, tag: str):
        if self._ignored_tags and tag == self._ignored_tags[-1]:
            self._ignored_tags.pop()

    def handle_data(self, data: str):
        if not self._ignored_tags:
            self.parts.append(data)


def extract_text(filename: str, payload: bytes) -> str:
    suffix = PurePath(filename).suffix.lower()

    try:
        if suffix in {".txt", ".md", ".markdown"}:
            text = payload.decode("utf-8-sig")
        elif suffix in {".html", ".htm"}:
            parser = _VisibleTextParser()
            parser.feed(payload.decode("utf-8-sig"))
            text = "\n".join(parser.parts)
        elif suffix == ".pdf":
            text = "\n".join(
                page.extract_text() or ""
                for page in PdfReader(BytesIO(payload)).pages
            )
        else:
            raise DocumentParseError(
                "Only UTF-8 Markdown, TXT, HTML, and PDF files are supported"
            )
    except (UnicodeDecodeError, ValueError) as exc:
        if isinstance(exc, DocumentParseError):
            raise
        raise DocumentParseError("The document could not be decoded") from exc
    except Exception as exc:
        if suffix != ".pdf":
            raise
        raise DocumentParseError("The PDF could not be read") from exc

    normalized = re.sub(r"[ \t]+\n", "\n", text)
    normalized = re.sub(r"\n{3,}", "\n\n", normalized).strip()
    if not normalized:
        raise DocumentParseError("The document contains no extractable text")
    return normalized


def split_into_chunks(
    text: str,
    *,
    max_chars: int = 1200,
    overlap: int = 150,
) -> list[str]:
    if max_chars < 1 or overlap < 0 or overlap >= max_chars:
        raise ValueError("Chunk size and overlap are invalid")

    normalized = re.sub(r"\r\n?", "\n", text).strip()
    if not normalized:
        return []

    chunks: list[str] = []
    start = 0

    while start < len(normalized):
        end = min(start + max_chars, len(normalized))
        if end < len(normalized):
            boundary = max(
                normalized.rfind("\n\n", start, end),
                normalized.rfind(" ", start, end),
            )
            if boundary > start + max_chars // 2:
                end = boundary

        chunk = normalized[start:end].strip()
        if chunk:
            chunks.append(chunk)

        if end >= len(normalized):
            break

        start = max(start + 1, end - overlap)
        while start < len(normalized) and normalized[start].isspace():
            start += 1

    return chunks
