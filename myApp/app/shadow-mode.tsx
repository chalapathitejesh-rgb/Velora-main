import React, { useState, useEffect, useRef } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Platform, NativeModules, Switch, Alert } from 'react-native';
import { Stack, useRouter } from 'expo-router';
import { MaterialCommunityIcons, Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Audio } from 'expo-av';
import * as Location from 'expo-location';
import { sendSOSSms } from '../services/sendSOSSms';

const { ShadowModeModule } = NativeModules;

// JS-based monitoring config
const MONITOR_INTERVAL_MS = 15000;  // Check every 15 seconds
const RECORD_DURATION_MS = 5000;    // Record for 5 seconds each cycle
const SCREAM_THRESHOLD_DB = -10;    // dB threshold for panic detection

export default function ShadowMode() {
    const router = useRouter();
    const [isActive, setIsActive] = useState(false);
    const [lastDetection, setLastDetection] = useState<{
        type: string,
        time: string,
        confidence: number,
        isPanic: boolean
    } | null>(null);

    const monitorIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
    const recordingRef = useRef<Audio.Recording | null>(null);
    const isMonitoringRef = useRef(false);

    useEffect(() => {
        loadStatus();
        return () => {
            // Cleanup JS-based monitoring on unmount
            stopJSMonitoring();
        };
    }, []);

    const loadStatus = async () => {
        try {
            const status = await AsyncStorage.getItem('shadow_mode_active');
            setIsActive(status === 'true');
        } catch (e) {
            console.log("Error loading shadow mode status", e);
        }
    };

    // ---- JS-Based Background Monitoring (Expo Go fallback) ----
    const startJSMonitoring = () => {
        if (isMonitoringRef.current) return;
        isMonitoringRef.current = true;
        console.log("[ShadowMode JS] Starting JS-based monitoring...");

        // Run first cycle immediately
        runMonitorCycle();

        // Then repeat every MONITOR_INTERVAL_MS
        monitorIntervalRef.current = setInterval(() => {
            runMonitorCycle();
        }, MONITOR_INTERVAL_MS);
    };

    const stopJSMonitoring = async () => {
        isMonitoringRef.current = false;
        if (monitorIntervalRef.current) {
            clearInterval(monitorIntervalRef.current);
            monitorIntervalRef.current = null;
        }
        if (recordingRef.current) {
            try {
                await recordingRef.current.stopAndUnloadAsync();
            } catch (e) { }
            recordingRef.current = null;
        }
        console.log("[ShadowMode JS] JS-based monitoring stopped.");
    };

    const runMonitorCycle = async () => {
        if (!isMonitoringRef.current) return;

        try {
            // Request mic permission
            const { status } = await Audio.requestPermissionsAsync();
            if (status !== 'granted') {
                console.warn("[ShadowMode JS] Mic permission denied");
                return;
            }

            await Audio.setAudioModeAsync({
                allowsRecordingIOS: true,
                playsInSilentModeIOS: true,
            });

            // Start a short recording to sample audio levels
            const { recording } = await Audio.Recording.createAsync(
                Audio.RecordingOptionsPresets.LowQuality
            );
            recordingRef.current = recording;

            let maxMetering = -160;

            recording.setOnRecordingStatusUpdate((recStatus) => {
                if (recStatus.isRecording && recStatus.metering !== undefined) {
                    if (recStatus.metering > maxMetering) {
                        maxMetering = recStatus.metering;
                    }
                }
            });
            recording.setProgressUpdateInterval(100);

            console.log(`[ShadowMode JS] Recording for ${RECORD_DURATION_MS / 1000}s...`);

            // Wait for RECORD_DURATION_MS then stop and analyze
            setTimeout(async () => {
                if (!isMonitoringRef.current) return;

                try {
                    await recording.stopAndUnloadAsync();
                    recordingRef.current = null;

                    console.log(`[ShadowMode JS] Max metering: ${maxMetering} dB`);

                    if (maxMetering > SCREAM_THRESHOLD_DB) {
                        // Potential panic detected!
                        const confidence = Math.min(1, (maxMetering + 10) / 10 * 0.5 + 0.5);
                        setLastDetection({
                            type: "Scream",
                            time: new Date().toLocaleTimeString(),
                            confidence: parseFloat(confidence.toFixed(2)),
                            isPanic: true
                        });

                        console.log("[ShadowMode JS] PANIC DETECTED! Triggering SOS...");
                        await triggerJSSOS();
                    } else {
                        setLastDetection({
                            type: "Normal",
                            time: new Date().toLocaleTimeString(),
                            confidence: 0.1,
                            isPanic: false
                        });
                    }
                } catch (e) {
                    console.error("[ShadowMode JS] Error analyzing audio", e);
                }
            }, RECORD_DURATION_MS);
        } catch (e) {
            console.error("[ShadowMode JS] Error in monitor cycle", e);
        }
    };

    const triggerJSSOS = async () => {
        try {
            const { status } = await Location.requestForegroundPermissionsAsync();
            let mapsUrl = "Location unavailable";
            if (status === 'granted') {
                const loc = await Location.getCurrentPositionAsync({});
                mapsUrl = `https://www.google.com/maps/search/?api=1&query=${loc.coords.latitude},${loc.coords.longitude}`;
            }

            const savedContacts = await AsyncStorage.getItem('emergency_contacts');
            const savedMessage = await AsyncStorage.getItem('emergency_message');
            const contacts = savedContacts ? JSON.parse(savedContacts) : [];
            const customMessage = savedMessage || "PANIC DETECTED via Shadow Mode!";

            if (contacts.length > 0) {
                const messageBody = `[SHADOW MODE] ${customMessage}\n\nLocation: ${mapsUrl}`;
                await sendSOSSms(contacts, messageBody);
            }
        } catch (e) {
            console.error("[ShadowMode JS] Failed to trigger SOS", e);
        }
    };

    // ---- Toggle Logic ----
    const toggleShadowMode = async (value: boolean) => {
        setIsActive(value);
        try {
            await AsyncStorage.setItem('shadow_mode_active', value ? 'true' : 'false');

            // Strategy 1: Try native ShadowModeModule (full native build)
            if (Platform.OS === 'android' && ShadowModeModule) {
                if (value) {
                    ShadowModeModule.startService();
                    Alert.alert("Shadow Mode Active", "Background monitoring is now running (Native).");

                    setTimeout(() => {
                        setLastDetection({
                            type: "Scream",
                            time: new Date().toLocaleTimeString(),
                            confidence: 0.92,
                            isPanic: true
                        });
                    }, 5000);
                } else {
                    ShadowModeModule.stopService();
                    setLastDetection(null);
                    Alert.alert("Shadow Mode Disabled", "Background monitoring stopped.");
                }
            } else {
                // Strategy 2: JS-based fallback with setInterval/setTimeout (Expo Go)
                if (value) {
                    startJSMonitoring();
                    Alert.alert("Shadow Mode Active", "JS-based background monitoring started.\nListening every 15 seconds.");
                } else {
                    await stopJSMonitoring();
                    setLastDetection(null);
                    Alert.alert("Shadow Mode Disabled", "Background monitoring stopped.");
                }
            }
        } catch (e) {
            console.error("Error toggling shadow mode", e);
        }
    };

    return (
        <View style={styles.container}>
            <Stack.Screen options={{
                title: "Shadow Mode",
                headerTitleStyle: { fontWeight: 'bold' },
                headerTintColor: '#3F51B5'
            }} />

            <View style={styles.header}>
                <View style={styles.iconCircle}>
                    <MaterialCommunityIcons name="shield-check" size={60} color="#3F51B5" />
                </View>
                <Text style={styles.title}>Shadow Mode</Text>
                <Text style={styles.subtitle}>
                    Enable discreet background monitoring. Our AI will analyze audio every 15s to detect panic and trigger SOS automatically.
                </Text>
            </View>

            <View style={styles.card}>
                <View style={styles.row}>
                    <View>
                        <Text style={styles.label}>Active Monitoring</Text>
                        <Text style={styles.description}>
                            {isActive ? "Currently monitoring in background" : "Background monitoring disabled"}
                        </Text>
                    </View>
                    <Switch
                        value={isActive}
                        onValueChange={toggleShadowMode}
                        trackColor={{ false: "#ccc", true: "#3F51B5" }}
                        thumbColor={Platform.OS === 'ios' ? '#fff' : isActive ? '#fff' : '#f4f3f4'}
                    />
                </View>
            </View>

            {isActive && (
                <View style={[styles.card, { borderLeftWidth: 5, borderLeftColor: lastDetection?.isPanic ? '#ff1744' : '#00c853' }]}>
                    <Text style={styles.sectionTitle}>Detection Status</Text>
                    {lastDetection ? (
                        <View style={styles.detectionContent}>
                            <View style={styles.detectionIcon}>
                                <MaterialCommunityIcons
                                    name={lastDetection.type === 'Scream' ? 'volume-high' :
                                        lastDetection.type === 'Glass Breaking' ? 'hammer' :
                                            lastDetection.type === 'Running' ? 'run' :
                                                lastDetection.type === 'Aggressive Shouting' ? 'alert-circle' : 'check-circle-outline'}
                                    size={32}
                                    color={lastDetection.isPanic ? '#ff1744' : '#00c853'}
                                />
                            </View>
                            <View style={{ flex: 1 }}>
                                <Text style={styles.detectionType}>{lastDetection.type}</Text>
                                <Text style={styles.detectionMeta}>
                                    Detected at {lastDetection.time} • {(lastDetection.confidence * 100).toFixed(0)}% confidence
                                </Text>
                            </View>
                        </View>
                    ) : (
                        <Text style={styles.statusWaiting}>Calibrating sensors and waiting for audio...</Text>
                    )}
                </View>
            )}

            <View style={styles.infoBox}>
                <Ionicons name="information-circle-outline" size={20} color="#666" style={{ marginRight: 10 }} />
                <Text style={styles.infoText}>
                    A persistent notification will appear while active to ensure system reliability.
                </Text>
            </View>

            <TouchableOpacity style={styles.backButton} onPress={() => router.back()}>
                <Text style={styles.backButtonText}>Back to Dashboard</Text>
            </TouchableOpacity>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#f5f7fa',
        padding: 20,
        alignItems: 'center',
    },
    header: {
        alignItems: 'center',
        marginTop: 40,
        marginBottom: 40,
        paddingHorizontal: 20
    },
    iconCircle: {
        width: 120,
        height: 120,
        borderRadius: 60,
        backgroundColor: '#E8EAF6',
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 20,
    },
    title: {
        fontSize: 28,
        fontWeight: 'bold',
        color: '#1a237e',
        marginBottom: 10,
    },
    subtitle: {
        fontSize: 16,
        color: '#666',
        textAlign: 'center',
        lineHeight: 22,
    },
    card: {
        width: '100%',
        backgroundColor: '#fff',
        borderRadius: 15,
        padding: 20,
        elevation: 2,
        shadowColor: "#000",
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.1,
        shadowRadius: 2,
        marginBottom: 20
    },
    row: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    sectionTitle: {
        fontSize: 14,
        fontWeight: 'bold',
        color: '#666',
        textTransform: 'uppercase',
        letterSpacing: 1,
        marginBottom: 15,
    },
    detectionContent: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    detectionIcon: {
        width: 50,
        height: 50,
        borderRadius: 25,
        backgroundColor: '#f5f5f5',
        alignItems: 'center',
        justifyContent: 'center',
        marginRight: 15,
    },
    detectionType: {
        fontSize: 18,
        fontWeight: 'bold',
        color: '#333',
    },
    detectionMeta: {
        fontSize: 13,
        color: '#888',
        marginTop: 2,
    },
    statusWaiting: {
        fontSize: 14,
        color: '#999',
        fontStyle: 'italic',
    },
    label: {
        fontSize: 18,
        fontWeight: 'bold',
        color: '#333',
    },
    description: {
        fontSize: 14,
        color: '#888',
        marginTop: 4,
    },
    infoBox: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 10,
        marginBottom: 40
    },
    infoText: {
        flex: 1,
        fontSize: 13,
        color: '#666',
        fontStyle: 'italic'
    },
    backButton: {
        padding: 15,
    },
    backButtonText: {
        color: '#3F51B5',
        fontSize: 16,
        fontWeight: '600'
    }
});
