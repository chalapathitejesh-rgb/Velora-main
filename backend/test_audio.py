import requests
import sys

URL = "http://172.22.234.231:8000/analyze-audio"

def test_endpoint(file_path):
    print(f"Testing {file_path}...")
    try:
        with open(file_path, "rb") as f:
            files = {
                "audio": (file_path, f, "audio/mpeg4-generic")
            }
            data = {
                "user_id": "test_script",
                "timestamp": "12345",
                "latitude": "0.0",
                "longitude": "0.0"
            }
            resp = requests.post(URL, data=data, files=files)
            print("Status Code:", resp.status_code)
            print("Response:", resp.json())
    except Exception as e:
        print("Error:", e)

if __name__ == "__main__":
    if len(sys.argv) < 2:
        print("Usage: python test_audio.py <path_to_audio_file>")
    else:
        test_endpoint(sys.argv[1])
