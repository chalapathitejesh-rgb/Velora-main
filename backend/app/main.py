from fastapi import FastAPI, UploadFile, File
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware
from app.routers import users, auth, panic, journey, contacts, safe_routes
from app.database import engine
from app import models
import sys
import os

# Ensure we can import from parent directory if needed, though running as module usually handles this if CWD is correct
# Attempt to import verify_gender from sibling module in parent directory (relative to app package)
# Since we run `uvicorn app.main:app` from `backend/`, `gender_detection` is in python path.
try:
    from gender_detection import verify_gender
except ImportError:
    # Fallback or logging if import fails
    print("Warning: Could not import gender_detection. Verify-gender endpoint may fail.")
    def verify_gender(data): return {"error": "Module not found"}

models.Base.metadata.create_all(bind=engine)

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],   # dev only
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(users.router)
app.include_router(auth.router)
app.include_router(panic.router)
app.include_router(journey.router)
app.include_router(contacts.router)
app.include_router(safe_routes.router)

@app.post("/verify-gender")
async def verify_gender_endpoint(file: UploadFile = File(...)):
    if not file:
         return JSONResponse(content={"error": "No file uploaded"}, status_code=400)
    
    file_bytes = await file.read()
    # verify_gender is synchronous, so it blocks the loop briefly. 
    # For heavy lifting, run_in_executor is better, but this is fine for now.
    result = verify_gender(file_bytes)
    return JSONResponse(content=result)
