import requests
import os
import wave
import struct
import time

BASE_URL = "http://127.0.0.1:8000"

def create_dummy_wav(filename, duration=5):
    with wave.open(filename, 'w') as f:
        f.setnchannels(1)
        f.setsampwidth(2)
        f.setframerate(44100)
        # Create silent frames
        f.writeframes(struct.pack('<h', 0) * (44100 * duration))

def test_analyze_audio():
    print("Testing /analyze-audio endpoint...")
    audio_file = "test_panic.wav"
    create_dummy_wav(audio_file)
    
    try:
        data = {
            "user_id": "test_user_123",
            "timestamp": str(int(time.time())),
            "latitude": "12.9716",
            "longitude": "77.5946"
        }
        
        with open(audio_file, 'rb') as f:
            files = {'audio': (audio_file, f, 'audio/wav')}
            response = requests.post(f"{BASE_URL}/analyze-audio", data=data, files=files)
            
        if response.status_code == 200:
            result = response.json()
            print(f"Success! Response: {result}")
            assert "panic_probability" in result
            assert "panic_detected" in result
        else:
            print(f"Failed with status code: {response.status_code}")
            print(f"Error: {response.text}")
            
    except Exception as e:
        print(f"An error occurred: {e}")
    finally:
        if os.path.exists(audio_file):
            os.remove(audio_file)

if __name__ == "__main__":
    # Ensure server is running before testing
    test_analyze_audio()
