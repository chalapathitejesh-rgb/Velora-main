import React, { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, Alert, ActivityIndicator, Platform } from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';

export default function OTPScreen() {
    const router = useRouter();
    const params = useLocalSearchParams();
    const { phone, name, password } = params;

    const [otp, setOtp] = useState('');
    const [loading, setLoading] = useState(false);
    const [resending, setResending] = useState(false);

    const getBackendUrl = () => {
        const debuggerHost = Constants.expoConfig?.hostUri;
        const localhost = debuggerHost?.split(':')[0] || '127.0.0.1';
        const host = localhost === '127.0.0.1' ? (Platform.OS === 'android' ? '10.0.2.2' : '127.0.0.1') : localhost;
        return `http://${host}:8000`;
    };

    const handleVerify = async () => {
        if (!otp || otp.length < 4) {
            Alert.alert('Error', 'Please enter the 4-digit OTP.');
            return;
        }

        setLoading(true);
        try {
            const backendUrl = getBackendUrl();

            // Step 1: Verify the OTP with backend
            const verifyRes = await fetch(`${backendUrl}/verify-otp`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ phone, otp }),
            });

            const verifyData = await verifyRes.json();

            if (!verifyRes.ok || verifyData.status === 'error') {
                Alert.alert('Invalid OTP', verifyData.detail || verifyData.message || 'The OTP you entered is incorrect.');
                return;
            }

            // Step 2: OTP verified — now register the user
            const registerRes = await fetch(`${backendUrl}/register`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ name, phone, password }),
            });

            const registerData = await registerRes.json();

            if (registerRes.ok) {
                // Save registration state locally
                await AsyncStorage.setItem('isRegistered', 'true');
                await AsyncStorage.setItem('userData', JSON.stringify({ name, phone }));

                Alert.alert('Success', 'Registration Complete! Welcome to SHE-GUARD.', [
                    { text: 'Go to Dashboard', onPress: () => router.replace('/dashboard') },
                ]);
            } else {
                // If already registered, still let them in
                if (registerData.detail === 'Phone number already registered' || registerData.id) {
                    await AsyncStorage.setItem('isRegistered', 'true');
                    await AsyncStorage.setItem('userData', JSON.stringify({ name, phone }));

                    Alert.alert('Welcome Back', 'You are already registered.', [
                        { text: 'Go to Dashboard', onPress: () => router.replace('/dashboard') },
                    ]);
                } else {
                    Alert.alert('Registration Failed', registerData.detail || 'Could not complete registration.');
                }
            }
        } catch (error) {
            console.error('Verification error:', error);
            Alert.alert('Error', 'Could not connect to the server. Please check your connection.');
        } finally {
            setLoading(false);
        }
    };

    const handleResend = async () => {
        setResending(true);
        try {
            const backendUrl = getBackendUrl();
            const response = await fetch(`${backendUrl}/send-otp`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ phone }),
            });

            const data = await response.json();

            if (response.ok && data.status === 'success') {
                Alert.alert('OTP Resent', `A new code has been sent to ${phone}`);
            } else {
                Alert.alert('Error', data.message || 'Failed to resend OTP.');
            }
        } catch (error) {
            console.error('Resend error:', error);
            Alert.alert('Error', 'Could not connect to the server.');
        } finally {
            setResending(false);
        }
    };

    return (
        <View style={styles.container}>
            <Text style={styles.title}>Verification</Text>
            <Text style={styles.subtitle}>
                Enter the 4-digit code sent to{'\n'}
                <Text style={styles.phoneText}>{phone}</Text>
            </Text>

            <TextInput
                style={styles.otpInput}
                placeholder="Enter OTP"
                placeholderTextColor="#ccc"
                value={otp}
                onChangeText={setOtp}
                keyboardType="numeric"
                maxLength={4}
                textAlign="center"
            />

            <TouchableOpacity
                style={[styles.button, loading && styles.buttonDisabled]}
                onPress={handleVerify}
                disabled={loading}
            >
                {loading ? (
                    <ActivityIndicator color="#fff" />
                ) : (
                    <Text style={styles.buttonText}>Verify & Complete Registration</Text>
                )}
            </TouchableOpacity>

            <TouchableOpacity
                onPress={handleResend}
                disabled={resending}
                style={styles.resendButton}
            >
                <Text style={styles.resendText}>
                    {resending ? 'Sending...' : 'Resend Code'}
                </Text>
            </TouchableOpacity>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        padding: 30,
        justifyContent: 'center',
        backgroundColor: '#fff',
    },
    title: {
        fontSize: 28,
        fontWeight: 'bold',
        marginBottom: 10,
        textAlign: 'center',
        color: '#6A0DAD',
    },
    subtitle: {
        fontSize: 16,
        color: '#666',
        marginBottom: 30,
        textAlign: 'center',
        lineHeight: 24,
    },
    phoneText: {
        fontWeight: 'bold',
        color: '#333',
    },
    otpInput: {
        height: 60,
        borderWidth: 2,
        borderColor: '#6A0DAD',
        borderRadius: 12,
        fontSize: 28,
        letterSpacing: 12,
        fontWeight: 'bold',
        color: '#333',
        backgroundColor: '#f9f9f9',
        marginBottom: 10,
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
        fontSize: 16,
        fontWeight: 'bold',
    },
    resendButton: {
        marginTop: 25,
        alignItems: 'center',
    },
    resendText: {
        color: '#6A0DAD',
        fontSize: 15,
        fontWeight: '600',
    },
});
