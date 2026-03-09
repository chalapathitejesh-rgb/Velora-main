
import React, { useState, useEffect, useRef } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Alert } from 'react-native';
import { useRouter } from 'expo-router';
import { Audio } from 'expo-av';
import * as Location from 'expo-location';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { MaterialCommunityIcons, Ionicons } from '@expo/vector-icons';
import { sendSOSSms } from '../services/sendSOSSms';

// Threshold for scream detection (in dB).
const SCREAM_THRESHOLD_DB = -10;
const TRIGGER_DURATION_MS = 500;

export default function Panic() {
    const router = useRouter();
    const [isListening, setIsListening] = useState(false);
    const [metering, setMetering] = useState(-160);
    const [permissionResponse, requestPermission] = Audio.usePermissions();
    const recordingRef = useRef<Audio.Recording | null>(null);
    const screamStartTimeRef = useRef<number | null>(null);

    useEffect(() => {
        return () => {
            stopRecording(); // Cleanup on unmount
        };
    }, []);

    const startRecording = async () => {
        try {
            if (permissionResponse?.status !== 'granted') {
                const resp = await requestPermission();
                if (resp.status !== 'granted') {
                    Alert.alert('Permission Denied', 'Microphone permission is required for Voice Panic.');
                    return;
                }
            }

            await Audio.setAudioModeAsync({
                allowsRecordingIOS: true,
                playsInSilentModeIOS: true,
            });

            // Start recording with metering
            const { recording } = await Audio.Recording.createAsync(
                Audio.RecordingOptionsPresets.LowQuality
            );

            recording.setOnRecordingStatusUpdate((status) => {
                if (status.isRecording && status.metering !== undefined) {
                    setMetering(status.metering);
                    checkAudioLevel(status.metering);
                }
            });
            recording.setProgressUpdateInterval(100);

            recordingRef.current = recording;
            setIsListening(true);
        } catch (err) {
            console.error('Failed to start recording', err);
            Alert.alert('Error', 'Failed to start voice detection.');
        }
    };

    const stopRecording = async () => {
        if (recordingRef.current) {
            try {
                await recordingRef.current.stopAndUnloadAsync();
            } catch (e) { }
            recordingRef.current = null;
        }
        setIsListening(false);
        setMetering(-160);
        screamStartTimeRef.current = null;
    };

    const checkAudioLevel = (level: number) => {
        if (level > SCREAM_THRESHOLD_DB) {
            if (screamStartTimeRef.current === null) {
                screamStartTimeRef.current = Date.now();
            } else {
                const duration = Date.now() - screamStartTimeRef.current;
                if (duration >= TRIGGER_DURATION_MS) {
                    triggerSOS();
                    stopRecording();
                }
            }
        } else {
            screamStartTimeRef.current = null;
        }
    };

    const triggerSOS = async () => {
        Alert.alert("SCREAM DETECTED", "Triggering SOS...", [{ text: "Cancel", style: "cancel" }]);

        try {
            const { status } = await Location.requestForegroundPermissionsAsync();
            if (status === 'granted') {
                const location = await Location.getCurrentPositionAsync({});
                const { latitude, longitude } = location.coords;
                const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${latitude},${longitude}`;

                const savedContacts = await AsyncStorage.getItem('emergency_contacts');
                const savedMessage = await AsyncStorage.getItem('emergency_message');
                const contacts = savedContacts ? JSON.parse(savedContacts) : [];
                const customMessage = savedMessage || "I need help! SCREAM DETECTED!";

                if (contacts.length > 0) {
                    const messageBody = `[VOICE PANIC] ${customMessage}\n\nLocation: ${mapsUrl}`;
                    await sendSOSSms(contacts, messageBody);
                } else {
                    Alert.alert("No Contacts", "No emergency contacts set.");
                }
            }
        } catch (e) {
            console.error(e);
            Alert.alert("Error", "Failed to send Voice SOS");
        }
    };

    return (
        <View style={styles.container}>
            <Text style={styles.title}>Voice Panic Guard</Text>
            <Text style={styles.subtitle}>
                We will listen for loud screams. If detected, SOS will be triggered automatically.
            </Text>

            <View style={[styles.visualizer, { opacity: isListening ? 1 : 0.3 }]}>
                <Ionicons
                    name={isListening ? "mic" : "mic-off"}
                    size={80}
                    color={isListening ? (metering > SCREAM_THRESHOLD_DB ? "red" : "#2196F3") : "#ccc"}
                />
                <Text style={styles.meterText}>Level: {metering.toFixed(0)} dB</Text>
            </View>

            {isListening ? (
                <TouchableOpacity style={[styles.button, styles.stopButton]} onPress={stopRecording}>
                    <Text style={styles.buttonText}>DEACTIVATE GUARD</Text>
                </TouchableOpacity>
            ) : (
                <TouchableOpacity style={[styles.button, styles.startButton]} onPress={startRecording}>
                    <Text style={styles.buttonText}>ACTIVATE VOICE GUARD</Text>
                </TouchableOpacity>
            )}

            <TouchableOpacity style={styles.backButton} onPress={() => router.back()}>
                <Text style={styles.backButtonText}>Back to Dashboard</Text>
            </TouchableOpacity>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        padding: 20,
        backgroundColor: '#fff',
        alignItems: 'center',
        justifyContent: 'center',
    },
    title: {
        fontSize: 28,
        fontWeight: 'bold',
        marginBottom: 10,
        color: '#D32F2F',
    },
    subtitle: {
        fontSize: 16,
        textAlign: 'center',
        color: '#666',
        marginBottom: 40,
    },
    visualizer: {
        width: 200,
        height: 200,
        borderRadius: 100,
        backgroundColor: '#f0f0f0',
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 40,
        borderWidth: 2,
        borderColor: '#ddd'
    },
    meterText: {
        marginTop: 10,
        fontSize: 18,
        fontVariant: ['tabular-nums'],
    },
    button: {
        width: '100%',
        padding: 20,
        borderRadius: 12,
        alignItems: 'center',
        marginBottom: 15,
    },
    startButton: {
        backgroundColor: '#2196F3',
    },
    stopButton: {
        backgroundColor: '#D32F2F',
    },
    buttonText: {
        color: '#fff',
        fontSize: 18,
        fontWeight: 'bold',
        textTransform: 'uppercase',
    },
    backButton: {
        padding: 10,
    },
    backButtonText: {
        color: '#666',
        fontSize: 16,
    }
});
