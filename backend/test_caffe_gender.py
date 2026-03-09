"""Quick test to verify the Caffe-based gender_detection module."""
import sys
try:
    from gender_detection import verify_gender
    print("Import OK")
    
    result = verify_gender(b"not an image")
    print(f"Result: {result}")
    
    if result["gender"] == "Error":
        print("PASS: invalid image handled correctly")
    else:
        print("UNEXPECTED: should have returned Error for invalid bytes")
    
    print("Done!")
except Exception as e:
    print(f"FAILED: {e}")
    import traceback
    traceback.print_exc()
