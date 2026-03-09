import React, { useState } from "react";
import { View, Text, StyleSheet, ScrollView, Alert, SafeAreaView, Platform, Linking } from "react-native";
import { useRouter } from "expo-router";
import * as Location from 'expo-location';
import AsyncStorage from '@react-native-async-storage/async-storage';
import SafetyStatusCard from "../components/SafetyStatusCard";
import SOSButton from "../components/SOSButton";
import ActionGrid from "../components/ActionGrid";
import api from '../services/api';
import { sendSOSSms } from '../services/sendSOSSms';

const Dashboard = () => {
    const router = useRouter();
    const [safetyStatus, setSafetyStatus] = useState<"safe" | "medium" | "high">("safe");
    const [locationText, setLocationText] = useState("Home - 123 Safe St, City");

    const handleSOS = async () => {
        try {
            // 1. Get Permission & Location
            const { status } = await Location.requestForegroundPermissionsAsync();
            if (status !== 'granted') {
                Alert.alert('Permission Denied', 'Location is needed for SOS.');
                return;
            }

            const location = await Location.getCurrentPositionAsync({});
            const { latitude, longitude } = location.coords;
            const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${latitude},${longitude}`;

            // 2. Get Contacts & Message
            const savedContacts = await AsyncStorage.getItem('emergency_contacts');
            const savedMessage = await AsyncStorage.getItem('emergency_message');

            const contacts = savedContacts ? JSON.parse(savedContacts) : [];
            const customMessage = savedMessage || "I need help! I am in danger.";

            if (contacts.length === 0) {
                Alert.alert("No Contacts", "Please add emergency contacts first.");
                router.push("/emergency-contacts");
                return;
            }

            // 3. Prepare Message
            const messageBody = `${customMessage}\n\nMy Location: ${mapsUrl}`;

            // 4. Trigger SMS (auto with fallback)
            await sendSOSSms(contacts, messageBody);

            // 5. Backend Call (Attempt)
            const payload = {
                latitude,
                longitude,
                contacts,
                message: customMessage
            };

            // Fire and forget backend call
            api.post('/trigger-sos', payload).catch(err => console.log("Backend SOS failed", err));

            // 6. Navigate to Emergency Screen
            router.push('/emergency');

        } catch (error) {
            console.log(error);
            Alert.alert("Error", "Failed to trigger SOS.");
        }
    };

    const handleStartJourney = () => {
        router.push("/journey");
    };

    const handleVoicePanic = () => {
        router.push("/panic");
    };

    const handleStealthMode = () => {
        router.push("/fake-shutdown");
    };

    const handleAreaRiskMap = () => {
        router.push("/areariskmap");
    };

    const handleEmergencyContacts = () => {
        router.push("/emergency-contacts");
    };

    const handleShadowMode = () => {
        router.push("/shadow-mode");
    };

    const handleSafeRoute = () => {
        router.push("/safe-route");
    };

    return (
        <SafeAreaView style={styles.safeArea}>
            <ScrollView contentContainerStyle={styles.container}>
                {/* Header Section */}
                <View style={styles.header}>
                    <Text style={styles.greeting}>Hello</Text>
                    <Text style={styles.subGreeting}>Your safety is active.</Text>
                </View>

                {/* Safety Status Card - Removed as per user request */}
                {/* <SafetyStatusCard status={safetyStatus} locationText={locationText} /> */}

                {/* SOS Button - Central & Prominent */}
                <SOSButton onPress={handleSOS} />

                {/* Action Grid */}
                <ActionGrid
                    onStartJourney={handleStartJourney}
                    onVoicePanic={handleVoicePanic}
                    onStealthMode={handleStealthMode}
                    onAreaRiskMap={handleAreaRiskMap}
                    onShadowMode={handleShadowMode}
                    onEmergencyContacts={handleEmergencyContacts}
                    onSafeRoute={handleSafeRoute}
                />


                <View style={styles.footer}>
                    <Text style={styles.footerText}>SHE-GUARD Active</Text>
                </View>

            </ScrollView>
        </SafeAreaView>
    );
};

const styles = StyleSheet.create({
    safeArea: {
        flex: 1,
        backgroundColor: "#f5f7fa",
    },
    container: {
        padding: 20,
        paddingBottom: 40,
        alignItems: "center", // Center SOS button
    },
    header: {
        width: "100%",
        marginBottom: 20,
        marginTop: 10,
    },
    greeting: {
        fontSize: 24,
        fontWeight: "bold",
        color: "#333",
    },
    subGreeting: {
        fontSize: 16,
        color: "#666",
        marginTop: 4,
    },
    footer: {
        marginTop: 30,
        alignItems: "center",
    },
    footerText: {
        color: "#999",
        fontSize: 12,
    },
});

export default Dashboard;
