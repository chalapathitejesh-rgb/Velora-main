import logging
import cv2
import numpy as np
import os

# Configure logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

# ================= MODEL PATHS =================

# Resolve paths relative to this file's directory
BASE_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "genderClassifier")

# Face detector (SSD)
FACE_PROTO = os.path.join(BASE_DIR, "deploy.prototxt")
FACE_MODEL = os.path.join(BASE_DIR, "res10_300x300_ssd_iter_140000.caffemodel")

# Gender classifier (CaffeNet)
GENDER_PROTO = os.path.join(BASE_DIR, "gender_deploy.prototxt")
GENDER_MODEL = os.path.join(BASE_DIR, "gender_net.caffemodel")

GENDER_LIST = ['Male', 'Female']
MODEL_MEAN_VALUES = (78.4263377603, 87.7689143744, 114.895847746)
FACE_CONFIDENCE_THRESHOLD = 0.7

# Lazy-loaded model references
_face_net = None
_gender_net = None


def _load_models():
    """Load Caffe models on first use (lazy loading)."""
    global _face_net, _gender_net

    if _face_net is not None and _gender_net is not None:
        return True

    try:
        # Validate model files exist
        for path in [FACE_PROTO, FACE_MODEL, GENDER_PROTO, GENDER_MODEL]:
            if not os.path.isfile(path):
                logger.error(f"Model file not found: {path}")
                return False

        logger.info("Loading Caffe face detection model...")
        _face_net = cv2.dnn.readNetFromCaffe(FACE_PROTO, FACE_MODEL)

        logger.info("Loading Caffe gender classification model...")
        _gender_net = cv2.dnn.readNetFromCaffe(GENDER_PROTO, GENDER_MODEL)

        logger.info("Caffe models loaded successfully.")
        return True

    except Exception as e:
        logger.error(f"Failed to load Caffe models: {e}")
        _face_net = None
        _gender_net = None
        return False


def verify_gender(image_data: bytes) -> dict:
    """
    Analyzes the gender of the face in the provided image data
    using OpenCV DNN with pre-trained Caffe models.

    Args:
        image_data: Bytes of the image file.

    Returns:
        dict: containing 'gender' (Male/Female/Error), 'is_female' (bool),
              'message', and 'confidence'.
    """
    try:
        logger.info("Starting gender verification (Caffe)...")

        # Load models on first call
        if not _load_models():
            return {
                "gender": "Error",
                "is_female": False,
                "message": "Gender detection models could not be loaded."
            }

        # Decode image bytes to numpy array
        nparr = np.frombuffer(image_data, np.uint8)
        img = cv2.imdecode(nparr, cv2.IMREAD_COLOR)

        if img is None:
            logger.error("Invalid image data: cv2.imdecode returned None")
            return {"gender": "Error", "is_female": False, "message": "Invalid image data"}

        h, w = img.shape[:2]

        # --- Step 1: Face Detection ---
        blob = cv2.dnn.blobFromImage(
            img, 1.0, (300, 300),
            (104.0, 177.0, 123.0)
        )
        _face_net.setInput(blob)
        detections = _face_net.forward()

        # Find the face with highest confidence
        best_confidence = 0
        best_box = None

        for i in range(detections.shape[2]):
            confidence = float(detections[0, 0, i, 2])
            if confidence > FACE_CONFIDENCE_THRESHOLD and confidence > best_confidence:
                best_confidence = confidence
                best_box = detections[0, 0, i, 3:7] * [w, h, w, h]

        if best_box is None:
            logger.warning("No face detected above confidence threshold.")
            return {
                "gender": "Error",
                "is_female": False,
                "message": "No face detected. Please ensure your face is clearly visible."
            }

        x1, y1, x2, y2 = best_box.astype(int)

        # Clamp coordinates to image bounds
        x1 = max(0, x1)
        y1 = max(0, y1)
        x2 = min(w, x2)
        y2 = min(h, y2)

        face = img[y1:y2, x1:x2]

        if face.size == 0:
            logger.warning("Detected face region is empty after clamping.")
            return {
                "gender": "Error",
                "is_female": False,
                "message": "Could not extract face region. Please try again."
            }

        # --- Step 2: Gender Classification ---
        faceBlob = cv2.dnn.blobFromImage(
            face, 1.0, (227, 227),
            MODEL_MEAN_VALUES,
            swapRB=False
        )

        _gender_net.setInput(faceBlob)
        genderPred = _gender_net.forward()

        gender_idx = genderPred[0].argmax()
        gender = GENDER_LIST[gender_idx]
        confidence = float(genderPred[0][gender_idx]) * 100  # as percentage

        is_female = gender == "Female"

        message = (
            "Gender verified successfully"
            if is_female
            else f"Access denied. Detected gender: {gender} ({confidence:.1f}%)"
        )

        logger.info(f"Verification complete: {gender} ({confidence:.1f}%), is_female={is_female}")

        return {
            "gender": gender,
            "is_female": is_female,
            "message": message,
            "confidence": confidence
        }

    except Exception as e:
        logger.error(f"Error in verify_gender: {e}")
        return {"gender": "Error", "is_female": False, "message": f"Server error: {str(e)}"}
