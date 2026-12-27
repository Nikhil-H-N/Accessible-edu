import pymupdf as fitz, re, io, zipfile
from pathlib import Path
from PIL import Image
from fastapi import HTTPException
from .db import *
from .agents import ask, key, embed, embedding_model


def png(img):
    img.thumbnail((1500, 1500))
    b = io.BytesIO()
    img.convert("RGB").save(b, "PNG")
    return b.getvalue()


def read_image(raw):
    im = Image.open(io.BytesIO(raw))
    if im.width * im.height > 24000000:
        raise ValueError()
    return png(im)


def ocr(raw):
    try:
        import pytesseract

        text = pytesseract.image_to_string(Image.open(io.BytesIO(raw)), timeout=30)
        if text.strip():
            return text
    except Exception:
        pass
    if key():
        return ask("ocr", {}, raw)["text"]
    raise HTTPException(
        422, "For scans install Tesseract on PATH or configure Gemini vision."
    )


def preview(d, n):
    return Path(d.path).parent / f"{n}.png"


def extract(d):
    path = Path(d.path)
    if path.suffix == ".pptx":
        from pptx import Presentation

        with zipfile.ZipFile(path) as z:
            if sum(x.file_size for x in z.infolist()) > 120000000:
                raise ValueError()
        for n, slide in enumerate(Presentation(path).slides, 1):
            blocks = []
            pictures = []
            for a in slide.shapes:
                if a.has_text_frame:
                    blocks.append(a.text)
                if a.has_table:
                    blocks.extend(
                        " | ".join(c.text for c in r.cells) for r in a.table.rows
                    )
                if a.shape_type == 13:
                    pictures.append(a.image.blob)
            if pictures:
                preview(d, n).write_bytes(read_image(max(pictures, key=len)))
            body = "\n".join(blocks)
            if pictures and not body.strip():
                body = ocr(preview(d, n).read_bytes())
            yield n, body, blocks, bool(pictures)
    elif path.suffix == ".pdf":
        with fitz.open(path) as pdf:
            if pdf.needs_pass or len(pdf) > 300:
                raise HTTPException(422, "Use an unlocked PDF of up to 300 pages.")
            for p in pdf:
                n = p.number + 1
                blocks = p.get_text("blocks", sort=True)
                body = "\n".join(b[4] for b in blocks if b[6] == 0)
                visual = bool(p.get_images() or p.get_drawings())
                scale = 1400 / max(p.rect.width, p.rect.height)
                raw = p.get_pixmap(matrix=fitz.Matrix(scale, scale)).tobytes("png")
                preview(d, n).write_bytes(raw)
                if not body.strip() and visual:
                    body = ocr(raw)
                yield n, body, blocks, visual
    else:
        raw = read_image(path.read_bytes())
        preview(d, 1).write_bytes(raw)
        yield 1, ocr(raw), [], True


def process(id):
    with Session() as s:
        d = s.get(Doc, id)

        def stage(name):
            d.stage = name
            s.commit()

        try:
            stage("Extracting content")
            for n, body, layout, v in extract(d):
                if n > 300 or len(body) > 150000:
                    raise ValueError()
                add(s, Page, doc=id, num=n, body=body, layout=layout, visual=v)
                chunk = ""
                for part in re.split(r"(?<=[.!?])\s+|\n+", body):
                    chunk += " " + part
                    while len(chunk) >= 1100:
                        add(s, Chunk, doc=id, page=n, body=chunk[:1700])
                        chunk = chunk[1700:]
                if chunk.strip():
                    add(s, Chunk, doc=id, page=n, body=chunk)
            if not s.query(Chunk).filter_by(doc=id).first():
                raise ValueError()
            stage("Identifying concepts")
            chapters = {}
            topics = {}
            pairs = []
            terms = set()
            for p in s.query(Page).filter_by(doc=id).order_by(Page.num):
                lines = [l.strip() for l in p.body.splitlines() if l.strip()]
                if not lines:
                    continue
                title = lines[0][:90]
                o = (
                    ask(
                        "outline",
                        dict(
                            text=p.body[:12000],
                            earlier=list(topics)[-40:],
                            subject=d.subject,
                        ),
                    )
                    if key()
                    else dict(
                        chapter=title,
                        topics=[title],
                        terms=re.findall(
                            r"\b[A-Z][A-Za-z-]{2,}(?: [A-Z][a-z]+)*", p.body
                        )[:10],
                        prerequisites=[],
                    )
                )
                name = o["chapter"] or title
                if name not in chapters:
                    chapters[name] = add(s, Chapter, doc=id, title=name).id
                for word in o["terms"]:
                    if word and word not in terms:
                        terms.add(word)
                        add(s, Term, doc=id, word=word, page=p.num)
                for label in o["topics"] or [title]:
                    topics[label] = add(
                        s,
                        Topic,
                        doc=id,
                        chapter=chapters[name],
                        page=p.num,
                        title=label,
                    ).id
                pairs += o["prerequisites"]
            stage("Checking visual pages")
            for p in s.query(Page).filter_by(doc=id, visual=True):
                t = s.query(Topic).filter_by(doc=id, page=p.num).first()
                if t and key():
                    x = ask("diagram", {}, preview(d, p.num).read_bytes())
                    if x["clear"]:
                        a = add(s, Diagram, doc=id, topic=t.id, info=x)
                        for node in x["nodes"]:
                            add(
                                s,
                                Component,
                                doc=id,
                                topic=t.id,
                                diagram=a.id,
                                info=node,
                            )
            stage("Building knowledge graph")
            for pair in pairs:
                if (
                    len(pair) == 2
                    and all(i in topics for i in pair)
                    and pair[0] != pair[1]
                ):
                    add(s, Edge, doc=id, src=topics[pair[0]], dst=topics[pair[1]])
            stage("Preparing assessment index")
            if key():
                index_document(s, d)
            stage("Ready")
        except Exception as e:
            s.rollback()
            if s.get(Doc, id):
                stage(
                    "Error: "
                    + (
                        str(e.detail)
                        if isinstance(e, HTTPException)
                        else "Cannot process this file. Check format, text and size."
                    )
                )


def index_document(s, d):
    chunks = s.query(Chunk).filter_by(doc=d.id).order_by(Chunk.id).all()
    for i in range(0, len(chunks), 32):
        batch = chunks[i : i + 32]
        for r, v in zip(batch, embed([r.body for r in batch]), strict=True):
            r.vector = v
    d.embedding_model = embedding_model()
