"""Basic PyMuPDF (.pdf) extractor into Canonical IR with scan detection."""
from __future__ import annotations

import hashlib
import os
from typing import Optional

import pymupdf as fitz  # PyMuPDF

from ..schemas import BlockIR, ContentSegment, MediaAsset


def extract_pdf_blocks(
    file_bytes: bytes,
    media_out_dir: Optional[str] = None,
    media_url_prefix: Optional[str] = None,
) -> tuple[list[BlockIR], list[MediaAsset], bool]:
    """Return (blocks, media_assets, is_probably_scanned)."""
    doc = fitz.open(stream=file_bytes, filetype="pdf")
    blocks: list[BlockIR] = []
    media: list[MediaAsset] = []
    b_idx = 0
    img_idx = 0
    total_chars = 0

    for page_num in range(len(doc)):
        page = doc[page_num]
        page_dict = page.get_text("dict")
        raw_blocks = page_dict.get("blocks", [])
        # Sort top-to-bottom, left-to-right
        raw_blocks.sort(key=lambda b: (round(b["bbox"][1] / 8), b["bbox"][0]))

        for rb in raw_blocks:
            btype = rb.get("type", 0)
            if btype == 0:  # text block
                for line in rb.get("lines", []):
                    segs: list[ContentSegment] = []
                    for span in line.get("spans", []):
                        txt = span.get("text", "")
                        if not txt:
                            continue
                        total_chars += len(txt.strip())
                        flags = span.get("flags", 0)
                        bold = bool(flags & 16)
                        italic = bool(flags & 2)
                        color_int = span.get("color", 0)
                        color_hex = f"{color_int:06X}" if color_int else None
                        if color_hex in ("000000", "FFFFFF"):
                            color_hex = None
                        segs.append(ContentSegment(kind="text", text=txt, bold=bold, italic=italic, color=color_hex))
                    full = "".join(s.text for s in segs).strip()
                    if full:
                        b_idx += 1
                        blocks.append(BlockIR(
                            block_id=f"b_{b_idx:04d}",
                            kind="paragraph",
                            text=full,
                            segments=segs,
                            page=page_num + 1,
                        ))
            elif btype == 1 and media_out_dir:
                img_bytes = rb.get("image")
                ext = "." + (rb.get("ext") or "png").lower()
                if img_bytes:
                    img_idx += 1
                    image_id = f"img_{img_idx:03d}"
                    filename = f"{image_id}{ext}"
                    os.makedirs(media_out_dir, exist_ok=True)
                    with open(os.path.join(media_out_dir, filename), "wb") as f:
                        f.write(img_bytes)
                    url = f"{media_url_prefix.rstrip('/')}/{filename}" if media_url_prefix else None
                    media.append(MediaAsset(
                        image_id=image_id,
                        filename=filename,
                        ext=ext,
                        mime_type=f"image/{ext.lstrip('.')}",
                        rel_path=filename,
                    ))
                    b_idx += 1
                    blocks.append(BlockIR(
                        block_id=f"b_{b_idx:04d}",
                        kind="paragraph",
                        text="",
                        segments=[ContentSegment(kind="image", image_id=image_id, image_url=url)],
                        page=page_num + 1,
                    ))

    avg_chars_per_page = total_chars / max(1, len(doc))
    is_scanned = avg_chars_per_page < 80
    return blocks, media, is_scanned
