"""PDF 첫 쪽이나 표지 그림을 사이트용 썸네일(WebP)로 바꾼다.

사용 예
    python scripts/make_cover.py "D:/자료/논문.pdf" spp-2026
    python scripts/make_cover.py "D:/자료/보고서.pdf" krict-2026 --kind report
    python scripts/make_cover.py "D:/자료/책표지.jpg" maestro-2026 --kind book
    python scripts/make_cover.py "D:/자료/펼침면표지.pdf" distep-2022-3 --kind report --crop 0.53,0,1,1
    python scripts/make_cover.py images/profile.png profile --kind portrait

결과
    images/covers/<id>.webp      목록과 책 쪽에서 쓰는 큰 그림
    images/covers/sm/<id>.webp   첫 화면 서가에서 쓰는 작은 그림
    images/<id>.webp             인물 사진(--kind portrait)

논문 첫 쪽에 있는 이메일과 전화번호는 흰 상자로 가린 뒤에 그림으로 바꾼다.
필요한 패키지: pip install pymupdf pillow
"""
from __future__ import annotations

import argparse
import re
from pathlib import Path

from PIL import Image, ImageChops, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "images" / "covers"

# 화면에 보이는 폭의 약 두 배
WIDTH = {"article": 280, "report": 360, "book": 520}
SM_HEIGHT = {"article": 280, "report": 304, "book": 336}
PORTRAIT = 1095  # 화면에 보이는 폭(365px)의 세 배. 원본이 이보다 작으면 원본 크기 그대로 둔다.

EMAIL = re.compile(r"[\w.+-]+\s?@\s?[\w-]+(?:\s?\.\s?[\w-]+)+")
PHONE = re.compile(r"\+?\d{0,3}[-\s)]?\(?0?\d{1,3}\)?[-\s.]\d{3,4}[-\s.]\d{4}")


def mask_contacts(page) -> int:
    """이메일과 전화번호가 들어 있는 글자 영역을 흰색으로 지운다."""
    import pymupdf

    n = 0
    for block in page.get_text("dict")["blocks"]:
        for line in block.get("lines", []):
            text = "".join(s["text"] for s in line["spans"])
            if EMAIL.search(text) or PHONE.search(text):
                for s in line["spans"]:
                    if EMAIL.search(text) and ("@" in s["text"] or EMAIL.search(s["text"])) or PHONE.search(s["text"]):
                        page.add_redact_annot(pymupdf.Rect(s["bbox"]), fill=(1, 1, 1))
                        n += 1
    if n:
        page.apply_redactions(images=pymupdf.PDF_REDACT_IMAGE_NONE)
    return n


def load(src: Path, page_no: int, mask: bool) -> tuple[Image.Image, int]:
    if src.suffix.lower() != ".pdf":
        return Image.open(src).convert("RGB"), 0
    import pymupdf

    doc = pymupdf.open(src)
    page = doc[page_no - 1]
    hidden = mask_contacts(page) if mask else 0
    zoom = 1500 / page.rect.width
    pix = page.get_pixmap(matrix=pymupdf.Matrix(zoom, zoom), alpha=False)
    return Image.frombytes("RGB", (pix.width, pix.height), pix.samples), hidden


def even_margins(im: Image.Image, margin: float = 0.075) -> Image.Image:
    """학술지마다 다른 흰 여백을 같은 폭으로 맞춘다."""
    grey = im.convert("L").point(lambda v: 255 if v > 232 else 0)
    box = ImageChops.invert(grey).getbbox()
    if not box:
        return im
    w = (box[2] - box[0]) / (1 - 2 * margin)
    pad = w * margin
    h = max(box[3] - box[1] + 2 * pad, w * 1.36)
    canvas = Image.new("RGB", (round(w), round(min(h, w * 1.46))), "white")
    part = im.crop((box[0], box[1], box[2], min(box[3], box[1] + canvas.height - round(pad))))
    canvas.paste(part, (round(pad), round(pad)))
    return canvas


def save(im: Image.Image, dst: Path, size: tuple[int, int], quality: int) -> None:
    out = im.resize(size, Image.LANCZOS, reducing_gap=3.0).filter(
        ImageFilter.UnsharpMask(radius=0.7, percent=70, threshold=2)
    )
    dst.parent.mkdir(parents=True, exist_ok=True)
    out.save(dst, "WEBP", quality=quality, method=6)


def make(src, ident, kind="article", page=1, crop=None, trim=None, mask=True, boxes=()) -> str:
    im, hidden = load(Path(src), page, mask)
    for l, t, r, b in boxes:  # 글자 정보가 없는 스캔본은 가릴 곳을 직접 지정
        im.paste("white", (round(l * im.width), round(t * im.height), round(r * im.width), round(b * im.height)))
        hidden += 1
    if crop:
        l, t, r, b = crop
        im = im.crop((round(l * im.width), round(t * im.height), round(r * im.width), round(b * im.height)))
    if trim if trim is not None else kind == "article":
        im = even_margins(im)
    w = WIDTH[kind]
    if im.width > im.height * 1.2:  # 가로로 넓은 표지
        w = round(w * 1.35)
    w = min(w, im.width)
    h = round(im.height * w / im.width)
    save(im, OUT / f"{ident}.webp", (w, h), 78)
    sh = SM_HEIGHT[kind]
    if im.width > im.height * 1.2:
        sh = round(sh * 0.66)
    sh = min(sh, im.height)
    sw = round(im.width * sh / im.height)
    save(im, OUT / "sm" / f"{ident}.webp", (sw, sh), 74)
    kb = lambda p: p.stat().st_size / 1024
    return (
        f"{ident:24s} {w}x{h} {kb(OUT / f'{ident}.webp'):5.1f}KB   sm {sw}x{sh} "
        f"{kb(OUT / 'sm' / f'{ident}.webp'):4.1f}KB   가린 연락처 {hidden}"
    )


def portrait(src, ident) -> str:
    """인물 사진은 선명도를 건드리지 않고 형식만 바꾼다."""
    im = Image.open(src).convert("RGB")
    if im.width > PORTRAIT:
        im = im.resize((PORTRAIT, round(im.height * PORTRAIT / im.width)), Image.LANCZOS)
    dst = ROOT / "images" / f"{ident}.webp"
    im.save(dst, "WEBP", quality=92, method=6)
    return f"{dst.name} {im.width}x{im.height} {dst.stat().st_size / 1024:.1f}KB"


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("source")
    ap.add_argument("id", help="data/*.yml 에 적은 id 와 같게")
    ap.add_argument("--kind", choices=[*WIDTH, "portrait"], default="article")
    ap.add_argument("--page", type=int, default=1, help="PDF 쪽 번호(1부터)")
    ap.add_argument("--crop", help="왼쪽,위,오른쪽,아래 비율. 예: 0.5,0,1,1")
    ap.add_argument("--hide", action="append", default=[], help="흰색으로 가릴 영역(비율). 스캔본의 이메일 등에 사용, 여러 번 가능")
    ap.add_argument("--no-mask", action="store_true", help="연락처를 가리지 않음")
    a = ap.parse_args()
    box = lambda s: tuple(float(x) for x in s.split(","))
    if a.kind == "portrait":
        raise SystemExit(print(portrait(a.source, a.id)))
    print(make(a.source, a.id, a.kind, a.page, box(a.crop) if a.crop else None, mask=not a.no_mask, boxes=[box(h) for h in a.hide]))
