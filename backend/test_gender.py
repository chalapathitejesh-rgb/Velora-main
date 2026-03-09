from gender_detection import verify_gender
import os

# Create a dummy image file for testing if one doesn't exist
# or just use a placeholder byte array to test error handling
# or better, skip if no image.

# Let's just test the import and function existence for now
print("Successfully imported verify_gender")

try:
    # Test with invalid bytes
    result = verify_gender(b"not an image")
    print(f"Result for invalid bytes: {result}")
    
    # We can't easily valid image test without an actual image file.
    # But this confirms the module loads and function runs.
except Exception as e:
    print(f"Error during test: {e}")
