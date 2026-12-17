
from sqlalchemy import Column, Integer, String, Float, DateTime, ForeignKey
from sqlalchemy.sql import func
from app.database import Base


class WasteScan(Base):
    __tablename__ = "waste_scans"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    image_path = Column(String(255), nullable=False)
    waste_category = Column(String(50))
    confidence = Column(Float)
    disposal_instructions = Column(String(500))
    scanned_at = Column(DateTime(timezone=True), server_default=func.now())
