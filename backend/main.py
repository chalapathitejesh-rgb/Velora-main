import os
import random

from fastapi import FastAPI, UploadFile, File
from fastapi.responses import JSONResponse
from pydantic import BaseModel
from twilio.rest import Client
from dotenv import load_dotenv

from utils import detect_panic
from gender_detection import verify_gender

# ── Load environment variables ──────────────────────────────────────────────
basedir = os.path.dirname(os.path.abspath(__file__))
load_dotenv(os.path.join(basedir, ".env"))

# ── Twilio configuration ────────────────────────────────────────────────────
TWILIO_ACCOUNT_SID = os.getenv("TWILIO_ACCOUNT_SID")
TWILIO_AUTH_TOKEN = os.getenv("TWILIO_AUTH_TOKEN")
TWILIO_PHONE_NUMBER = os.getenv("TWILIO_PHONE_NUMBER", "+17817306663")

if TWILIO_ACCOUNT_SID and TWILIO_AUTH_TOKEN:
    twilio_client = Client(TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN)
    print("✅ Twilio client initialised successfully.")
else:
    twilio_client = None
    print("⚠️  Warning: Twilio credentials not found. SMS will not be sent.")

# ── Pydantic models ─────────────────────────────────────────────────────────
class OTPRequest(BaseModel):
    phone: str

class OTPVerify(BaseModel):
    phone: str
    otp: str

# ── In-memory OTP store (use a DB / cache in production) ────────────────────
otps_db: dict[str, str] = {}

# ── FastAPI app ──────────────────────────────────────────────────────────────
app = FastAPI()


@app.get("/")
def home():
    return {"message": "Women Safety application"}


@app.post("/send-otp")
def send_otp(request: OTPRequest):
    """Generate a 4-digit OTP and send it via Twilio SMS."""
    otp = str(random.randint(1000, 9999))
    otps_db[request.phone] = otp
    print(f"OTP for {request.phone} is: {otp}")

    if twilio_client:
        try:
            to_number = request.phone
            if not to_number.startswith("+"):
                to_number = "+91" + to_number

            message = twilio_client.messages.create(
                from_=TWILIO_PHONE_NUMBER,
                body=f'Your SHE-GUARD OTP is: {otp}',
                to=to_number,
            )
            print(f"Twilio Message SID: {message.sid}")
        except Exception as e:
            print(f"Failed to send SMS: {e}")
            return {"status": "error", "message": f"Failed to send SMS: {e}"}
    else:
        print("Twilio client not available — OTP logged to console only.")

    return {"status": "success", "message": "OTP sent successfully"}


@app.post("/verify-otp")
def verify_otp(request: OTPVerify):
    """Verify the OTP that was sent to the user's phone."""
    stored_otp = otps_db.get(request.phone)
    if stored_otp and stored_otp == request.otp:
        del otps_db[request.phone]  # one-time use
        return {"status": "success", "message": "OTP verified"}
    return {"status": "error", "message": "Invalid OTP"}


@app.post("/detect")
def detect(audio: bytes):
    return JSONResponse(content={"result": detect_panic(audio)})


@app.post("/verify-gender")
async def verify_gender_endpoint(file: UploadFile = File(...)):
    if not file:
        return JSONResponse(content={"error": "No file uploaded"}, status_code=400)

    file_bytes = await file.read()
    result = verify_gender(file_bytes)
    return JSONResponse(content=result)
