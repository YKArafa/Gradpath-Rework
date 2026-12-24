from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from server.src.routers import (
    auth_router,
    users_router,
    institutes_router,
    students_router,
    transcripts_router,
    current_courses_router,
    courses_router,
    degrees_router,
    majors_router,
)

app = FastAPI(
    title="GradPath API",
    description="FastAPI Backend for GradPath - Academic Pathways, Degrees, Courses & Transcripts",
    version="1.0.0",
    docs_url="/docs",
    redoc_url="/redoc"
)

# CORS middleware for frontend / client communication
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Register all controller routers under /api/v1
API_PREFIX = "/api/v1"
app.include_router(auth_router, prefix=API_PREFIX)
app.include_router(users_router, prefix=API_PREFIX)
app.include_router(institutes_router, prefix=API_PREFIX)
# Also alias /institutions to /institutes for flexibility
app.include_router(institutes_router, prefix=f"{API_PREFIX}/institutions", tags=["Institutes"], include_in_schema=False)
app.include_router(students_router, prefix=API_PREFIX)
app.include_router(transcripts_router, prefix=API_PREFIX)
app.include_router(current_courses_router, prefix=API_PREFIX)
app.include_router(courses_router, prefix=API_PREFIX)
app.include_router(degrees_router, prefix=API_PREFIX)
app.include_router(majors_router, prefix=API_PREFIX)


@app.get("/health", tags=["Health"])
def health_check():
    return {
        "status": "healthy",
        "service": "GradPath API"
    }


# Mount built React frontend (client/dist) if available
import os
from pathlib import Path
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

CLIENT_DIST = Path(__file__).resolve().parent.parent.parent / "client" / "dist"
if CLIENT_DIST.exists():
    assets_dir = CLIENT_DIST / "assets"
    if assets_dir.exists():
        app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="assets")

    @app.get("/{full_path:path}", include_in_schema=False)
    async def serve_spa(full_path: str):
        file_path = CLIENT_DIST / full_path
        if file_path.is_file():
            return FileResponse(file_path)
        index_file = CLIENT_DIST / "index.html"
        if index_file.exists():
            return FileResponse(index_file)
        return {"message": "Welcome to GradPath API", "docs": "/docs"}


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("server.src.main:app", host="0.0.0.0", port=8000, reload=True)

