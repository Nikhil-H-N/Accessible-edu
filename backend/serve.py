import logging, os
from app.main import app
from fastapi.responses import FileResponse
from pathlib import Path
import uvicorn

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s %(name)s: %(message)s",
)

root = (Path(__file__).parent.parent / "frontend" / "dist").resolve()


@app.get("/{path:path}")
def frontend(path: str):
    target = (root / path).resolve()
    return FileResponse(
        target
        if target.is_relative_to(root) and target.is_file()
        else root / "index.html"
    )


if __name__ == "__main__":
    uvicorn.run(app, host=os.getenv("HOST", "127.0.0.1"), port=8739)
