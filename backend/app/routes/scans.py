
import uuid
from pathlib import Path

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import WasteScan
from app.routes.auth import get_current_user
from app.services.waste_classifier import classify_waste

router = APIRouter(prefix="/scans", tags=["Waste Scanner"])

UPLOAD_DIR = Path(__file__).resolve().parents[2] / "uploads"
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)


@router.post("/classify")
async def scan_waste(
    image: UploadFile = File(...),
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

    try:
        result = classify_waste(image_bytes, image.content_type)

        filename = f"{uuid.uuid4().hex}_{Path(image.filename).name}"
        file_path = UPLOAD_DIR / filename
        file_path.write_bytes(image_bytes)

        new_scan = WasteScan(
            user_id=current_user.id,
            image_path=str(file_path),
            waste_category=result["category"],
            confidence=float(result["confidence"]),
            disposal_instructions=result["disposal_instructions"]
        )

        db.add(new_scan)
        db.commit()
        db.refresh(new_scan)

        return {
            "message": "Waste classified successfully",
            "scan_id": new_scan.id,
            "item_name": result["item_name"],
            "category": new_scan.waste_category,
            "confidence": new_scan.confidence,
            "disposal_instructions": new_scan.disposal_instructions
        }

    except Exception as e:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail=f"Waste classification failed: {str(e)}"
        )


@router.get("/history")
def get_scan_history(
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user)
):
    scans = (
        db.query(WasteScan)
        .filter(WasteScan.user_id == current_user.id)
        .order_by(WasteScan.scanned_at.desc())
        .all()
    )

    return {
        "total_scans": len(scans),
        "history": [
            {
                "scan_id": scan.id,
                "category": scan.waste_category,
                "confidence": scan.confidence,
                "disposal_instructions": scan.disposal_instructions,
                "scanned_at": scan.scanned_at
            }
            for scan in scans
        ]
    }


DISPOSAL_GUIDE = {
    "Biodegradable": {
        "description": "Waste that decomposes naturally.",
        "examples": ["Fruit peels", "Vegetable scraps", "Food waste", "Leaves"],
        "instructions": [
            "Put the waste in a green wet-waste bin.",
            "Use it for composting where facilities are available.",
            "Avoid mixing it with plastic or hazardous waste."
        ]
    },
    "Recyclable": {
        "description": "Materials that can be processed and reused.",
        "examples": ["Paper", "Cardboard", "Plastic bottles", "Metal cans"],
        "instructions": [
            "Clean and dry recyclable items.",
            "Separate paper, plastic, glass and metal.",
            "Place them in the appropriate dry-waste collection bin."
        ]
    },
    "Hazardous": {
        "description": "Waste that can harm people or the environment.",
        "examples": ["Batteries", "Paint containers", "Chemical waste", "Bulbs"],
        "instructions": [
            "Never mix hazardous waste with regular household waste.",
            "Keep batteries and chemicals separate.",
            "Take them to an authorized hazardous-waste collection centre."
        ]
    },
    "Residual": {
        "description": "Waste that cannot be easily recycled or composted.",
        "examples": ["Sanitary waste", "Contaminated wrappers", "Used tissues"],
        "instructions": [
            "Wrap sanitary and contaminated waste securely.",
            "Place residual waste in the designated bin.",
            "Do not mix it with recyclable or compostable materials."
        ]
    }
}


@router.get("/disposal-guide")
def get_disposal_guide():
    return {
        "message": "Smart Disposal Guide",
        "categories": DISPOSAL_GUIDE
    }


