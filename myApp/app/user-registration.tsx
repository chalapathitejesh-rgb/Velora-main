import React, { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, Alert, ScrollView, Platform, ActivityIndicator } from 'react-native';
import { useRouter } from 'expo-router';
import Constants from 'expo-constants';

export default function UserRegistration() {
    const router = useRouter();
    const [name, setName] = useState('');
    const [password, setPassword] = useState('');
    const [phone, setPhone] = useState('');
    const [loading, setLoading] = useState(false);

    const getBackendUrl = () => {
        const debuggerHost = Constants.expoConfig?.hostUri;
        const localhost = debuggerHost?.split(':')[0] || '127.0.0.1';
        const host = localhost === '127.0.0.1' ? (Platform.OS === 'android' ? '10.0.2.2' : '127.0.0.1') : localhost;
        return `http://${host}:8000`;
    };

    const handleSendOtp = async () => {
        if (!name || !password || !phone) {
            Alert.alert("Missing Details", "Please enter Name, Password, and Mobile Number.");
            return;
        }

        if (phone.length < 10) {
            Alert.alert("Invalid Number", "Please enter a valid mobile number.");
            return;
        }

        setLoading(true);
        try {
            const backendUrl = getBackendUrl();
            console.log("Sending OTP to:", phone, "via", backendUrl);

            const response = await fetch(`${backendUrl}/send-otp`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ phone }),
            });

            const data = await response.json();

            if (response.ok && data.status === 'success') {
                Alert.alert("OTP Sent", `A verification code has been sent to ${phone}`, [
                    {
                        text: "Enter OTP",
                        onPress: () => {
                            router.push({
                                pathname: '/otp',
                                params: { name, phone, password },
                            });
                        },
                    },
                ]);
            } else {
                Alert.alert("Error", data.message || "Failed to send OTP. Please try again.");
            }
        } catch (e) {
            console.error("Send OTP error:", e);
            Alert.alert("Error", "Could not connect to the server. Please check your connection.");
        } finally {
            setLoading(false);
        }
    };

    return (
        <ScrollView contentContainerStyle={styles.container}>
            <Text style={styles.header}>SHE-GUARD</Text>
            <Text style={styles.subHeader}>Create your account to get started</Text>

            <View style={styles.inputContainer}>
                <Text style={styles.label}>Full Name</Text>
                <TextInput
                    style={styles.input}
                    placeholder="Enter your name"
                    placeholderTextColor="#aaa"
                    value={name}
                    onChangeText={setName}
                />
            </View>

            <View style={styles.inputContainer}>
                <Text style={styles.label}>Mobile Number</Text>
                <TextInput
                    style={styles.input}
                    placeholder="Enter 10-digit mobile number"
                    placeholderTextColor="#aaa"
                    value={phone}
                    onChangeText={setPhone}
                    keyboardType="phone-pad"
                    maxLength={13}
                />
            </View>

            <View style={styles.inputContainer}>
                <Text style={styles.label}>Password</Text>
                <TextInput
                    style={styles.input}
                    placeholder="Create a password"
                    placeholderTextColor="#aaa"
                    value={password}
                    onChangeText={setPassword}
                    secureTextEntry
                    autoCapitalize="none"
                />
            </View>

            <TouchableOpacity
                style={[styles.button, loading && styles.buttonDisabled]}
                onPress={handleSendOtp}
                disabled={loading}
            >
                {loading ? (
                    <ActivityIndicator color="#fff" />
                ) : (
                    <Text style={styles.buttonText}>Send OTP & Register</Text>
                )}
            </TouchableOpacity>

            <Text style={styles.note}>
                An OTP will be sent to your mobile number for verification.
            </Text>
        </ScrollView>
    );
}

const styles = StyleSheet.create({
    container: {
        flexGrow: 1,
        padding: 30,
        justifyContent: 'center',
        backgroundColor: '#fff',
    },
    header: {
        fontSize: 32,
        fontWeight: 'bold',
        color: '#6A0DAD',
        marginBottom: 8,
        textAlign: 'center',
    },
    subHeader: {
        fontSize: 16,
        color: '#666',
        marginBottom: 40,
        textAlign: 'center',
    },
    inputContainer: {
        marginBottom: 20,
    },
    label: {
        fontSize: 14,
        fontWeight: '600',
        color: '#333',
        marginBottom: 5,
    },
    input: {
        borderWidth: 1,
        borderColor: '#ddd',
        borderRadius: 8,
        padding: 15,
        fontSize: 16,
        backgroundColor: '#f9f9f9',
    },
    button: {
        backgroundColor: '#6A0DAD',
        padding: 18,
        borderRadius: 8,
        alignItems: 'center',
        marginTop: 20,
    },
    buttonDisabled: {
        opacity: 0.7,
    },
    buttonText: {
        color: '#fff',
        fontSize: 18,
        fontWeight: 'bold',
    },
    note: {
        fontSize: 12,
        color: '#999',
        textAlign: 'center',
        marginTop: 15,
    },
});
