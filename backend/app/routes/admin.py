
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import User, BinReport, WasteScan
from app.routes.auth import get_current_user

router = APIRouter(prefix="/admin", tags=["Admin Dashboard"])


# Check whether the logged-in user is an admin
def get_admin_user(
    current_user: User = Depends(get_current_user)
):
    if current_user.role != "admin":
        raise HTTPException(
            status_code=403,
            detail="Admin access required"
        )

    return current_user


# Request body for updating report status
class StatusUpdate(BaseModel):
    status: Literal["Pending", "Verified", "Rejected", "Resolved"]


# View all bin reports
@router.get("/reports")
def get_all_reports(
    db: Session = Depends(get_db),
    admin: User = Depends(get_admin_user)
):
    reports = (
        db.query(BinReport)
        .order_by(BinReport.created_at.desc())
        .all()
    )

    return {
        "total_reports": len(reports),
        "reports": [
            {
                "report_id": report.id,
                "user_id": report.user_id,
                "description": report.description,
                "image_path": report.image_path,
                "latitude": report.latitude,
                "longitude": report.longitude,
                "status": report.status,
                "created_at": report.created_at
            }
            for report in reports
        ]
    }


# Update a report's status
@router.patch("/reports/{report_id}/status")
def update_report_status(
    report_id: int,
    data: StatusUpdate,
    db: Session = Depends(get_db),
    admin: User = Depends(get_admin_user)
):
    report = db.query(BinReport).filter(
        BinReport.id == report_id
    ).first()

    if not report:
        raise HTTPException(
            status_code=404,
            detail="Report not found"
        )

    report.status = data.status
    db.commit()
    db.refresh(report)

    return {
        "message": "Report status updated successfully",
        "report_id": report.id,
        "status": report.status
    }


# View dashboard statistics
@router.get("/stats")
def get_admin_stats(
    db: Session = Depends(get_db),
    admin: User = Depends(get_admin_user)
):
    total_users = db.query(User).count()
    total_scans = db.query(WasteScan).count()
    total_reports = db.query(BinReport).count()

    pending_reports = db.query(BinReport).filter(
        BinReport.status == "Pending"
    ).count()

    resolved_reports = db.query(BinReport).filter(
        BinReport.status == "Resolved"
    ).count()

    return {
        "total_users": total_users,
        "total_scans": total_scans,
        "total_reports": total_reports,
        "pending_reports": pending_reports,
        "resolved_reports": resolved_reports
    }
