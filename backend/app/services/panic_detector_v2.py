import numpy as np
import librosa
import os
try:
    import tensorflow as tf
    from tensorflow.keras import layers, models
    TENSORFLOW_AVAILABLE = True
except ImportError:
    TENSORFLOW_AVAILABLE = False

class PanicModel:
    def __init__(self, model_path=None):
        self.model_path = model_path
        self.model = None
        if TENSORFLOW_AVAILABLE:
            self.model = self._build_model()
            if model_path and os.path.exists(model_path):
                self.model.load_weights(model_path)

    def _build_model(self):
        """ Sample CNN-LSTM Architecture for Multi-class Sound Classification """
        model = models.Sequential([
            # Input shape: (timesteps, features) e.g., (None, 40) for MFCCs
            layers.Input(shape=(None, 40)), 
            
            # Convolutional layers to extract spatial features from spectral data
            layers.Reshape((-1, 40, 1)), # Add channel dimension
            layers.Conv2D(32, (3, 3), activation='relu', padding='same'),
            layers.MaxPooling2D((2, 2)),
            layers.Conv2D(64, (3, 3), activation='relu', padding='same'),
            layers.MaxPooling2D((2, 2)),
            
            # Reshape back for LSTM
            layers.Reshape((-1, 64 * 10)), 
            
            # LSTM layers for temporal features
            layers.LSTM(128, return_sequences=True),
            layers.LSTM(64),
            
            # Dense layers for multi-class classification
            layers.Dense(64, activation='relu'),
            layers.Dropout(0.3),
            layers.Dense(5, activation='softmax') # 5 classes: Normal, Scream, Glass, Running, Shouting
        ])
        
        model.compile(optimizer='adam', loss='categorical_crossentropy', metrics=['accuracy'])
        return model

    def extract_mfcc(self, audio_path, n_mfcc=40):
        try:
            # Note: librosa.load requires ffmpeg for certain formats on Windows
            y, sr = librosa.load(audio_path, sr=22050)
            mfcc = librosa.feature.mfcc(y=y, sr=sr, n_mfcc=n_mfcc)
            # Normalize and transpose (timesteps, n_mfcc)
            mfcc = mfcc.T
            return mfcc
        except Exception as e:
            print(f"Error extracting MFCC: {e}")
            return None

    def predict(self, audio_path):
        """
        Runs inference on the audio file.
        Returns: (panic_detected, sound_type, confidences)
        """
        classes = ["Normal", "Scream", "Glass Breaking", "Running", "Aggressive Shouting"]
        
        mfcc = self.extract_mfcc(audio_path)
        if mfcc is None:
            return False, "Error", {c: 0.0 for c in classes}
        
        if not TENSORFLOW_AVAILABLE:
            # Mock high-level logic for demonstration
            energy = np.mean(np.abs(mfcc))
            variance = np.var(mfcc)
            
            # Simulate detection based on energy characteristics
            if energy > 60:
                idx = 1 # Scream
            elif energy > 45 and variance > 500:
                idx = 2 # Glass Breaking
            elif energy > 35 and variance < 100:
                idx = 3 # Running
            elif energy > 30:
                idx = 4 # Shouting
            else:
                idx = 0 # Normal
                
            confidences = {c: 0.05 for c in classes}
            confidences[classes[idx]] = 0.85
            
            panic_detected = idx > 0
            return panic_detected, classes[idx], confidences

        # Predicted results if TF is available
        input_data = np.expand_dims(mfcc, axis=0)
        predictions = self.model.predict(input_data)[0]
        
        idx = np.argmax(predictions)
        confidences = {classes[i]: float(predictions[i]) for i in range(len(classes))}
        
        return idx > 0, classes[idx], confidences

# Singleton instance
detector_v2 = PanicModel()
