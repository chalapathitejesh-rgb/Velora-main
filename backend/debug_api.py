import requests
import os

def test_api():
    url = "http://127.0.0.1:8000/verify-gender"
    image_path = os.path.abspath(os.path.join(os.path.dirname(__file__), "../myApp/assets/images/icon.png"))
    
    if not os.path.exists(image_path):
        print(f"Error: Image file not found at {image_path}")
        # Try another common path or just create a dummy file if needed
        return

    print(f"Testing API at {url} with image {image_path}...")
    try:
        with open(image_path, 'rb') as f:
            files = {'file': ('icon.png', f, 'image/png')}
            response = requests.post(url, files=files)
        
        print(f"Status Code: {response.status_code}")
        print("Raw Response Body:")
        print(response.text)
        
        try:
            json_resp = response.json()
            if 'message' in json_resp:
                print("\nSUCCESS: 'message' field found in response.")
                print(f"Message: {json_resp['message']}")
                # Check if it's the NEW message format
                if "Please ensure your face is clearly visible" in json_resp['message']:
                    print("CONFIRMED: Backend is running the NEW code.")
                elif "No face detected" == json_resp['message']:
                     print("WARNING: Backend might be running OLD code (if message matches old format exactly).")
                     print("Old format: 'No face detected'")
                     print("New format: 'No face detected. Please ensure your face is clearly visible.'")
            else:
                print("\nFAILURE: 'message' field NOT found in response.")
                print("The backend server is likely running old code.")
        except:
             print("Could not parse JSON.")

    except Exception as e:
        print(f"Request failed: {e}")

if __name__ == "__main__":
    test_api()
