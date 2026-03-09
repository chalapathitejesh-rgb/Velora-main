import React, { useEffect, useState, useRef } from 'react';
import { View, Text, StyleSheet, Alert, ScrollView, TextInput, Modal, TouchableOpacity, Dimensions, ActivityIndicator } from 'react-native';
import { router } from 'expo-router';
import * as Location from 'expo-location';
import Button from '../components/Button';
import Input from '../components/Input';
import MapView, { Marker, PROVIDER_GOOGLE } from '../components/MapView';
import AsyncStorage from '@react-native-async-storage/async-storage';
import api from '../services/api';
import { sendSOSSms } from '../services/sendSOSSms';

export default function Journey() {
    // Journey State
    const [tracking, setTracking] = useState(false);
    const [location, setLocation] = useState<Location.LocationObjectCoords | null>(null);
    const [status, setStatus] = useState('Not Started');
    const subscriptionRef = useRef<Location.LocationSubscription | null>(null);

    // Timer State
    const [timerActive, setTimerActive] = useState(false);
    const [timerDuration, setTimerDuration] = useState('');
    const [timeLeft, setTimeLeft] = useState(0);

    // Safety Check State
    const [showSafetyCheck, setShowSafetyCheck] = useState(false);
    const [safetyCountdown, setSafetyCountdown] = useState(15);

    // Start Location Tracking on Mount
    useEffect(() => {
        (async () => {
            try {
                const { status: permStatus } = await Location.requestForegroundPermissionsAsync();
                if (permStatus !== 'granted') {
                    Alert.alert('Permission Denied', 'Location permission is required.');
                    return;
                }

                // Get initial location immediately
                const initialLocation = await Location.getCurrentPositionAsync({});
                setLocation(initialLocation.coords);

                // Start watching position
                subscriptionRef.current = await Location.watchPositionAsync(
                    {
                        accuracy: Location.Accuracy.High,
                        timeInterval: 5000,
                        distanceInterval: 5,
                    },
                    (newLocation) => {
                        setLocation(newLocation.coords);
                    }
                );
            } catch (e) {
                console.log("Error getting location", e);
            }
        })();

        return () => {
            // Cleanup on unmount
            if (subscriptionRef.current) {
                subscriptionRef.current.remove();
            }
            setTimerActive(false);
        };
    }, []);

    // Effect to send location to backend ONLY if tracking (Journey Started)
    useEffect(() => {
        if (tracking && location) {
            api.post('/location-update', {
                latitude: location.latitude,
                longitude: location.longitude,
                speed: location.speed || 0,
                timestamp: Date.now()
            }).catch(err => console.log('Location upload failed', err));
        }
    }, [location, tracking]);

    // Timer Logic
    useEffect(() => {
        let interval: any;
        if (timerActive && timeLeft > 0) {
            interval = setInterval(() => {
                setTimeLeft((prev) => prev - 1);
            }, 1000);
        } else if (timerActive && timeLeft === 0) {
            // Timer finished naturally
            triggerSafetyCheck();
            setTimerActive(false);
        }
        return () => clearInterval(interval);
    }, [timerActive, timeLeft]);

    // Safety Countdown Logic
    useEffect(() => {
        let interval: any;
        if (showSafetyCheck && safetyCountdown > 0) {
            interval = setInterval(() => {
                setSafetyCountdown((prev) => prev - 1);
            }, 1000);
        } else if (showSafetyCheck && safetyCountdown === 0) {
            handleUnsafe();
        }
        return () => clearInterval(interval);
    }, [showSafetyCheck, safetyCountdown]);

    const triggerSafetyCheck = () => {
        setSafetyCountdown(15);
        setShowSafetyCheck(true);
    };

    const handleImSafe = () => {
        setShowSafetyCheck(false);
        setTimerActive(false);
        Alert.alert("Safety Confirmed", "Timer stopped. Journey continuing.");
    };

    // Pre-load contacts for instant access
    const [emergencyContacts, setEmergencyContacts] = useState<any[]>([]);
    const [emergencyMessage, setEmergencyMessage] = useState<string>("I need help! I am in danger.");

    useEffect(() => {
        const loadContacts = async () => {
            const savedContacts = await AsyncStorage.getItem('emergency_contacts');
            const savedMessage = await AsyncStorage.getItem('emergency_message');
            if (savedContacts) setEmergencyContacts(JSON.parse(savedContacts));
            if (savedMessage) setEmergencyMessage(savedMessage);
        };
        loadContacts();
    }, []);

    const handleUnsafe = async () => {
        setShowSafetyCheck(false);
        try {
            await api.post('/timer-expired');

            Alert.alert('SOS Triggered', 'Opening SMS...');

            if (emergencyContacts.length > 0) {
                // 2. Prepare Message
                const mapsUrl = location
                    ? `https://www.google.com/maps/search/?api=1&query=${location.latitude},${location.longitude}`
                    : "Location unavailable";
                const messageBody = `${emergencyMessage}\n\nMy Location: ${mapsUrl}`;

                // 3. Trigger SMS (auto with fallback)
                await sendSOSSms(emergencyContacts, messageBody);
            } else {
                Alert.alert("No Contacts", "SOS triggered but no contacts saved.");
            }

            router.push('/emergency');
        } catch (e) {
            console.log("SOS Error", e);
            Alert.alert('SOS Triggered', 'Alerting emergency contacts (Offline Mode)!');
            router.push('/emergency');
        }
    };

    const extendTimer = () => {
        setTimeLeft((prev) => prev + 600); // Add 10 minutes
        Alert.alert('Extended', 'Added 10 minutes to the timer.');
    };

    const formatTime = (seconds: number) => {
        const m = Math.floor(seconds / 60);
        const s = seconds % 60;
        return `${m}:${s < 10 ? '0' : ''}${s}`;
    };

    const startJourney = async () => {
        // Start Timer if duration is set
        if (timerDuration.trim() !== '') {
            const minutes = parseInt(timerDuration);
            if (!isNaN(minutes) && minutes > 0) {
                setTimeLeft(minutes * 60);
                setTimerActive(true);
            } else {
                Alert.alert('Invalid Timer', 'Please enter a valid number of minutes or leave blank.');
                return;
            }
        }

        try {
            await api.post('/start-journey');
            setStatus('Tracking Active');
            setTracking(true);
            Alert.alert("Journey Started", "We are monitoring your location.");
        } catch (error: any) {
            Alert.alert('Error', 'Could not start journey session on server');
        }
    };

    const stopJourney = async () => {
        setTimerActive(false);
        setTimeLeft(0);
        setShowSafetyCheck(false);
        try {
            await api.post('/stop-journey');
        } catch (e) { }

        setTracking(false);
        setStatus('Journey Ended');
        router.back();
    };

    return (
        <ScrollView contentContainerStyle={styles.container}>
            <Text style={styles.title}>Journey & Safety Timer</Text>

            {/* Location Section */}
            <View style={styles.section}>
                <Text style={styles.sectionTitle}>Live Tracking</Text>

                <View style={styles.mapContainer}>
                    {location ? (
                        <MapView
                            style={styles.map}
                            initialRegion={{
                                latitude: location.latitude,
                                longitude: location.longitude,
                                latitudeDelta: 0.01,
                                longitudeDelta: 0.01,
                            }}
                            region={{
                                latitude: location.latitude,
                                longitude: location.longitude,
                                latitudeDelta: 0.01,
                                longitudeDelta: 0.01,
                            }}
                            provider={PROVIDER_GOOGLE}
                        >
                            <Marker
                                coordinate={{
                                    latitude: location.latitude,
                                    longitude: location.longitude
                                }}
                                title="My Location"
                            />
                        </MapView>
                    ) : (
                        <View style={styles.mapPlaceholder}>
                            <ActivityIndicator size="large" color="#6A0DAD" />
                            <Text style={styles.mapText}>Acquiring GPS...</Text>
                        </View>
                    )}
                </View>

                <View style={styles.statusBox}>
                    <Text style={styles.statusLabel}>Status:</Text>
                    <Text style={[styles.statusValue, { color: tracking ? 'green' : 'red' }]}>
                        {status}
                    </Text>
                </View>
            </View>

            {/* Timer Section */}
            <View style={styles.section}>
                <Text style={styles.sectionTitle}>Safety Timer (Optional)</Text>
                {!tracking ? (
                    <View style={styles.timerInputContainer}>
                        <Input
                            placeholder="Enter minutes (e.g. 30)"
                            value={timerDuration}
                            onChangeText={setTimerDuration}
                            keyboardType="numeric"
                            label="Set duration (mins)"
                        />
                    </View>
                ) : (
                    timerActive ? (
                        <View style={styles.activeTimerContainer}>
                            <Text style={styles.timerDisplay}>{formatTime(timeLeft)}</Text>
                            <Text style={styles.timerWarning}>Journey active. Confirm safety to stop.</Text>
                            <Button title="+ 10 Mins" onPress={extendTimer} variant="outline" style={{ marginTop: 10 }} />
                        </View>
                    ) : (
                        <Text style={{ textAlign: 'center', color: '#666', marginBottom: 10 }}>Timer not set</Text>
                    )
                )}
            </View>

            {/* Main Action Button */}
            <View style={styles.actionContainer}>
                {!tracking ? (
                    <Button title="Start Journey" onPress={startJourney} />
                ) : (
                    <Button title="End Journey & Stop Timer" onPress={stopJourney} variant="danger" />
                )}
            </View>

            {/* Safety Check Modal */}
            <Modal
                visible={showSafetyCheck}
                transparent={true}
                animationType="slide"
            >
                <View style={styles.modalOverlay}>
                    <View style={styles.modalContent}>
                        <Text style={styles.modalTitle}>ARE YOU SAFE?</Text>
                        <Text style={styles.modalSubtitle}>Timer expired.</Text>
                        <Text style={styles.modalTimer}>{safetyCountdown}s</Text>
                        <Text style={styles.modalWarning}>SOS will be sent automatically.</Text>

                        <TouchableOpacity style={styles.safeButton} onPress={handleImSafe}>
                            <Text style={styles.safeButtonText}>I AM SAFE</Text>
                        </TouchableOpacity>

                        <TouchableOpacity style={styles.sosButton} onPress={handleUnsafe}>
                            <Text style={styles.sosButtonText}>SOS NOW</Text>
                        </TouchableOpacity>
                    </View>
                </View>
            </Modal>

        </ScrollView>
    );
}

const styles = StyleSheet.create({
    container: {
        flexGrow: 1,
        padding: 20,
        backgroundColor: '#fff',
        alignItems: 'center',
    },
    title: {
        fontSize: 24,
        fontWeight: 'bold',
        marginBottom: 20,
    },
    section: {
        width: '100%',
        marginBottom: 30,
        padding: 15,
        backgroundColor: '#f8f9fa',
        borderRadius: 15,
        borderWidth: 1,
        borderColor: '#e9ecef'
    },
    sectionTitle: {
        fontSize: 18,
        fontWeight: 'bold',
        marginBottom: 15,
        color: '#343a40'
    },
    mapContainer: {
        width: '100%',
        height: 250,
        borderRadius: 10,
        overflow: 'hidden',
        marginBottom: 15,
        borderWidth: 1,
        borderColor: '#ced4da'
    },
    map: {
        width: '100%',
        height: '100%',
    },
    mapPlaceholder: {
        width: '100%',
        height: '100%',
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: '#e9ecef',
    },
    mapText: {
        color: '#adb5bd',
        fontSize: 16,
        marginTop: 10,
    },
    statusBox: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between'
    },
    statusLabel: {
        fontSize: 16,
        fontWeight: '600'
    },
    statusValue: {
        fontSize: 16,
        fontWeight: 'bold'
    },
    timerInputContainer: {
        width: '100%'
    },
    activeTimerContainer: {
        alignItems: 'center',
        width: '100%'
    },
    timerDisplay: {
        fontSize: 48,
        fontWeight: 'bold',
        color: '#d63384',
        marginBottom: 5
    },
    timerWarning: {
        color: '#6c757d',
        marginBottom: 15,
        textAlign: 'center'
    },
    actionContainer: {
        width: '100%',
        marginTop: 10,
        marginBottom: 30
    },
    // Modal Styles
    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.8)', // Dark overlay
        justifyContent: 'center',
        alignItems: 'center',
    },
    modalContent: {
        width: '85%',
        backgroundColor: '#fff',
        borderRadius: 20,
        padding: 30,
        alignItems: 'center',
        elevation: 10,
    },
    modalTitle: {
        fontSize: 28,
        fontWeight: 'bold',
        color: '#333',
        marginBottom: 10,
    },
    modalSubtitle: {
        fontSize: 18,
        color: '#666',
        marginBottom: 10,
    },
    modalTimer: {
        fontSize: 60,
        fontWeight: 'bold',
        color: '#D32F2F', // Red
        marginBottom: 5,
    },
    modalWarning: {
        fontSize: 14,
        color: '#555',
        marginBottom: 30,
        fontStyle: 'italic',
    },
    safeButton: {
        backgroundColor: '#4CAF50', // Green
        paddingVertical: 15,
        paddingHorizontal: 40,
        borderRadius: 30,
        width: '100%',
        alignItems: 'center',
        marginBottom: 15,
    },
    safeButtonText: {
        color: '#fff',
        fontSize: 20,
        fontWeight: 'bold',
    },
    sosButton: {
        borderColor: '#D32F2F',
        borderWidth: 2,
        paddingVertical: 12,
        paddingHorizontal: 40,
        borderRadius: 30,
        width: '100%',
        alignItems: 'center',
    },
    sosButtonText: {
        color: '#D32F2F',
        fontSize: 16,
        fontWeight: 'bold',
    },
});
