
import uuid
from pathlib import Path

from fastapi import (
    APIRouter,
    Depends,
    File,
    Form,
    HTTPException,
    UploadFile
)
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import BinReport
from app.routes.auth import get_current_user

router = APIRouter(prefix="/reports", tags=["Bin Reports"])

UPLOAD_DIR = Path(__file__).resolve().parents[2] / "uploads" / "reports"
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)


@router.post("/")
async def create_report(
    image: UploadFile = File(...),
    description: str = Form(...),
    latitude: float = Form(...),
    longitude: float = Form(...),
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user)
):
    allowed_types = ["image/jpeg", "image/png", "image/webp"]

    if image.content_type not in allowed_types:
        raise HTTPException(
            status_code=400,
            detail="Only JPG, PNG and WEBP images are allowed"
        )

    image_bytes = await image.read()

    if not image_bytes:
        raise HTTPException(status_code=400, detail="Empty image")

    if len(image_bytes) > 5 * 1024 * 1024:
        raise HTTPException(
            status_code=400,
            detail="Image must be smaller than 5 MB"
        )

    filename = f"{uuid.uuid4().hex}_{Path(image.filename).name}"
    file_path = UPLOAD_DIR / filename

    try:
        file_path.write_bytes(image_bytes)

        new_report = BinReport(
            user_id=current_user.id,
            image_path=str(file_path),
            description=description,
            latitude=latitude,
            longitude=longitude,
            status="Pending"
        )

        db.add(new_report)
        db.commit()
        db.refresh(new_report)

        return {
            "message": "Bin report submitted successfully",
            "report_id": new_report.id,
            "status": new_report.status
        }

    except Exception:
        db.rollback()
        if file_path.exists():
            file_path.unlink()
        raise HTTPException(
            status_code=500,
            detail="Failed to submit bin report"
        )


@router.get("/my-reports")
def get_my_reports(
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user)
):
    reports = (
        db.query(BinReport)
        .filter(BinReport.user_id == current_user.id)
        .order_by(BinReport.created_at.desc())
        .all()
    )

    return {
        "total_reports": len(reports),
        "reports": [
            {
                "report_id": report.id,
                "description": report.description,
                "latitude": report.latitude,
                "longitude": report.longitude,
                "status": report.status,
                "created_at": report.created_at
            }
            for report in reports
        ]
    }
