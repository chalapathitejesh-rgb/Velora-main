import os
import random

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from twilio.rest import Client
from dotenv import load_dotenv

from app import models, schemas
from app.database import SessionLocal

# ── Load .env from backend root ─────────────────────────────────────────────
basedir = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
load_dotenv(os.path.join(basedir, ".env"))

# ── Twilio setup ─────────────────────────────────────────────────────────────
TWILIO_ACCOUNT_SID = os.getenv("TWILIO_ACCOUNT_SID")
TWILIO_AUTH_TOKEN = os.getenv("TWILIO_AUTH_TOKEN")
TWILIO_PHONE_NUMBER = os.getenv("TWILIO_PHONE_NUMBER", "+17817306663")

if TWILIO_ACCOUNT_SID and TWILIO_AUTH_TOKEN:
    twilio_client = Client(TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN)
    print("✅ Twilio client initialised in auth router.")
else:
    twilio_client = None
    print("⚠️  Twilio credentials missing – SMS will NOT be sent.")

# ── In-memory OTP store for users who haven't registered yet ─────────────────
pending_otps: dict[str, str] = {}

router = APIRouter(tags=["Authentication"])


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


# ─────────────────────────────────────────────────────────────────────────────
# POST /send-otp   –  generate OTP & send via Twilio SMS
# ─────────────────────────────────────────────────────────────────────────────
@router.post("/send-otp")
def send_otp(data: schemas.OTPRequest):
    """Generate a 4-digit OTP and send it to the given phone via Twilio SMS."""
    otp_code = str(random.randint(1000, 9999))
    pending_otps[data.phone] = otp_code
    print(f"📱 OTP for {data.phone}: {otp_code}")

    if twilio_client:
        try:
            to_number = data.phone
            if not to_number.startswith("+"):
                to_number = "+91" + to_number

            msg = twilio_client.messages.create(
                from_=TWILIO_PHONE_NUMBER,
                body=f"Your SHE-GUARD OTP is: {otp_code}",
                to=to_number,
            )
            print(f"Twilio SID: {msg.sid}")
        except Exception as e:
            print(f"Twilio error: {e}")
            return {"status": "error", "message": f"Failed to send SMS: {e}"}
    else:
        print("Twilio unavailable – OTP printed to console only.")

    return {"status": "success", "message": "OTP sent successfully"}


# ─────────────────────────────────────────────────────────────────────────────
# POST /verify-otp   –  check the OTP the user entered
# ─────────────────────────────────────────────────────────────────────────────
@router.post("/verify-otp")
def verify_otp(data: schemas.OTPVerify, db: Session = Depends(get_db)):
    """Verify OTP – checks both in-memory store (new users) and DB (existing)."""
    # 1) Check in-memory store first (pre-registration flow)
    stored = pending_otps.get(data.phone)
    if stored and stored == data.otp:
        del pending_otps[data.phone]
        return {"status": "success", "message": "OTP verified successfully"}

    # 2) Fallback: check DB (for users already registered)
    db_user = db.query(models.User).filter(models.User.phone == data.phone).first()
    if db_user and db_user.otp == data.otp:
        db_user.otp = None
        db.commit()
        return {"status": "success", "message": "OTP verified successfully"}

    raise HTTPException(status_code=400, detail="Invalid OTP")


# ─────────────────────────────────────────────────────────────────────────────
# POST /register   –  create user account (called AFTER OTP is verified)
# ─────────────────────────────────────────────────────────────────────────────
@router.post("/register", response_model=schemas.UserResponse)
def register(user: schemas.UserCreate, db: Session = Depends(get_db)):
    db_user = db.query(models.User).filter(models.User.phone == user.phone).first()
    if db_user:
        # Already registered – treat as success for demo
        return db_user

    fake_hashed_password = user.password + "notreallyhashed"
    db_user = models.User(
        name=user.name,
        phone=user.phone,
        password=fake_hashed_password,
    )
    db.add(db_user)
    db.commit()
    db.refresh(db_user)
    return db_user


# ─────────────────────────────────────────────────────────────────────────────
# POST /login
# ─────────────────────────────────────────────────────────────────────────────
@router.post("/login", response_model=schemas.UserResponse)
def login(user: schemas.UserLogin, db: Session = Depends(get_db)):
    db_user = db.query(models.User).filter(models.User.phone == user.phone).first()
    if not db_user:
        raise HTTPException(status_code=400, detail="Invalid credentials")
    if db_user.password != user.password + "notreallyhashed":
        raise HTTPException(status_code=400, detail="Invalid credentials")

    return db_user
