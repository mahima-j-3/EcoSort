from fastapi import FastAPI
from fastapi.security import HTTPBearer
from fastapi.middleware.cors import CORSMiddleware

from app.database import Base, engine
from app import models
Base.metadata.create_all(bind=engine)
from app.routes.auth import router as auth_router
from app.routes.scans import router as scans_router
from app.routes.reports import router as reports_router
from app.routes.admin import router as admin_router

security = HTTPBearer()
app = FastAPI(
    title="EcoSort API",
    description="AI-powered Waste Segregation and Management Platform",
    version="1.0.0"
)

app.include_router(auth_router)
app.include_router(scans_router)
app.include_router(reports_router)
app.include_router(admin_router)
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
    "http://localhost:1234",
    "http://127.0.0.1:1234",
    "https://eco-sort-ruddy.vercel.app"
],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Create database tables
Base.metadata.create_all(bind=engine)


@app.get("/")
def home():
    return {
        "message": "Welcome to EcoSort API!",
        "status": "Running"
    }


@app.get("/health")
def health_check():
    return {"status": "healthy"}
