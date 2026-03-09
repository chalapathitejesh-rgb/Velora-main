import { CameraView, useCameraPermissions } from 'expo-camera';
import { useState, useRef, useEffect } from 'react';
import { Button, StyleSheet, Text, TouchableOpacity, View, Image, ActivityIndicator, Alert, Platform } from 'react-native';
import { useRouter } from 'expo-router';
import Constants from 'expo-constants';
import AsyncStorage from '@react-native-async-storage/async-storage';

export default function GenderVerificationScreen() {
    const [permission, requestPermission] = useCameraPermissions();
    const [photo, setPhoto] = useState<string | null>(null);
    const [loading, setLoading] = useState(false);
    const cameraRef = useRef<CameraView>(null);
    const router = useRouter();

    const [cameraReady, setCameraReady] = useState(false);

    useEffect(() => {
        if (permission && !permission.granted) {
            requestPermission();
        }
    }, [permission]);

    if (!permission) {
        // Camera permissions are still loading
        return <View />;
    }

    if (!permission.granted) {
        // Camera permissions are not granted yet
        return (
            <View style={styles.container}>
                <Text style={styles.message}>We need your permission to show the camera for gender verification.</Text>
                <Button onPress={requestPermission} title="grant permission" />
            </View>
        );
    }

    const onCameraReady = () => {
        setCameraReady(true);
    };

    const takePicture = async () => {
        if (cameraRef.current && cameraReady) {
            try {
                console.log("Attempting to take picture...");
                const photo = await cameraRef.current.takePictureAsync({
                    quality: 0.5,
                });
                console.log("Picture captured:", photo.uri);
                setPhoto(photo.uri);
            } catch (error) {
                console.error("Failed to take picture:", error);
                Alert.alert("Error", "Failed to capture image: " + (error instanceof Error ? error.message : String(error)));
            }
        } else if (!cameraReady) {
            Alert.alert("Camera not ready", "Please wait for the camera to initialize.");
        }
    };

    const retakePicture = () => {
        setPhoto(null);
    };

    const verifyGender = async () => {
        if (!photo) return;

        setLoading(true);
        try {
            // Create a form data object
            const formData = new FormData();
            formData.append('file', {
                uri: photo,
                name: 'selfie.jpg',
                type: 'image/jpeg',
            } as any);

            // Dynamically determine the backend URL
            const debuggerHost = Constants.expoConfig?.hostUri;
            const localhost = debuggerHost?.split(':')[0] || '127.0.0.1'; // fallback to localhost
            // If running on Android Emulator, 10.0.2.2 is the host machine
            const host = localhost === '127.0.0.1' ? (Platform.OS === 'android' ? '10.0.2.2' : '127.0.0.1') : localhost;

            const backendUrl = `http://${host}:8000/verify-gender`;
            console.log("Connecting to backend at:", backendUrl);


            const response = await fetch(backendUrl, {
                method: 'POST',
                body: formData,
                headers: {
                    'Content-Type': 'multipart/form-data',
                },
            });

            const data = await response.json();

            if (response.ok) {
                console.log("Verification response:", data);
                if (data.is_female) {
                    Alert.alert("Success", "Gender verified successfully!", [
                        { text: "Continue", onPress: () => router.replace('/user-registration') }
                    ]);
                } else {
                    // Use the specific message from backend (e.g., "No face detected" or "Detected Man")
                    const denialReason = data.message || "Gender verification failed. Only women are permitted for safety reasons.";
                    Alert.alert("Access Denied", denialReason, [
                        { text: "Try Again", onPress: () => setPhoto(null) }
                    ]);
                }
            } else {
                Alert.alert("Error", data.detail || data.message || "Verification failed on server.", [
                    { text: "OK" }
                ]);
            }

        } catch (error) {
            console.error("Verification error:", error);
            Alert.alert("Error", "Could not connect to verification server.");
        } finally {
            setLoading(false);
        }
    };

    function toggleCameraFacing() {
        // For selfie, usually front is default, but good to have option
        // implementation skipped for now to keep it simple, defaulting to front
    }

    if (photo) {
        return (
            <View style={styles.container}>
                <Image source={{ uri: photo }} style={styles.preview} />
                <View style={styles.buttonContainer}>
                    {loading ? (
                        <ActivityIndicator size="large" color="#0000ff" />
                    ) : (
                        <>
                            <TouchableOpacity style={styles.button} onPress={retakePicture}>
                                <Text style={styles.text}>Retake</Text>
                            </TouchableOpacity>
                            <TouchableOpacity style={styles.button} onPress={verifyGender}>
                                <Text style={styles.text}>Verify</Text>
                            </TouchableOpacity>
                        </>
                    )}
                </View>
            </View>
        );
    }

    return (
        <View style={styles.container}>
            <CameraView
                style={styles.camera}
                facing="front"
                mode="picture"
                ref={cameraRef}
                onCameraReady={onCameraReady}
            />
            <View style={styles.buttonContainer}>
                <TouchableOpacity style={styles.button} onPress={takePicture}>
                    <Text style={styles.text}>Capture</Text>
                </TouchableOpacity>
            </View>

        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        justifyContent: 'center',
    },
    message: {
        textAlign: 'center',
        paddingBottom: 10,
    },
    camera: {
        flex: 1,
    },
    buttonContainer: {
        position: 'absolute',
        bottom: 64,
        left: 0,
        right: 0,
        flexDirection: 'row',
        justifyContent: 'center',
        backgroundColor: 'transparent',
    },
    button: {
        flex: 1,
        alignSelf: 'flex-end',
        alignItems: 'center',
        backgroundColor: 'rgba(0,0,0,0.5)',
        padding: 10,
        margin: 5,
        borderRadius: 5,
    },
    text: {
        fontSize: 24,
        fontWeight: 'bold',
        color: 'white',
    },
    preview: {
        flex: 1,
    },

});
