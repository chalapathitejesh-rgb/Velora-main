import React, { useState } from "react";
import {
    View,
    Text,
    TextInput,
    TouchableOpacity,
    StyleSheet,
    ScrollView,
    Alert,
} from "react-native";
import { useRouter } from "expo-router";
import api from "../services/api";
import AsyncStorage from '@react-native-async-storage/async-storage';

interface Contact {
    id: number;
    name: string;
    phone: string;
    relationship: string;
}

const RegistrationScreen = () => {
    const router = useRouter();
    const [name, setName] = useState("");
    const [email, setEmail] = useState("");
    const [phone, setPhone] = useState("");

    // Initializing with 2 empty contacts
    const [contacts, setContacts] = useState<Contact[]>([
        { id: 1, name: "", phone: "", relationship: "" },
        { id: 2, name: "", phone: "", relationship: "" },
    ]);

    const handleContactChange = (id: number, field: keyof Contact, value: string) => {
        const updatedContacts = contacts.map((contact) =>
            contact.id === id ? { ...contact, [field]: value } : contact
        );
        setContacts(updatedContacts);
    };

    const addContact = () => {
        if (contacts.length < 3) {
            setContacts([
                ...contacts,
                { id: contacts.length + 1, name: "", phone: "", relationship: "" },
            ]);
        } else {
            Alert.alert("Limit Reached", "You can add a maximum of 3 emergency contacts.");
        }
    };

    const removeContact = (id: number) => {
        if (contacts.length > 2) {
            setContacts(contacts.filter(c => c.id !== id));
        } else {
            Alert.alert("Minimum Contacts", "You must have at least 2 emergency contacts.");
        }
    };

    const handleRegister = async () => {
        // Basic validation
        if (!name || !email || !phone) {
            Alert.alert("Error", "Please fill in all personal details.");
            return;
        }

        const validContacts = contacts.filter(c => c.name && c.phone);
        // We allow registration even if contacts are illustrative, but let's encourage them
        if (validContacts.length < 1) {
            // Relaxed constraint for testing, or keep strict?
            // "name, mail, mobile" was the request. Contacts might be secondary now.
            // I'll warn but proceed if user confirms? Or just Require 1?
            // Let's require 1 for safety app context.
            Alert.alert("Error", "Please add at least 1 emergency contact.");
            return;
        }

        try {
            // Save payload to params or temp storage to send after OTP
            // Or send OTP request now

            // For this flow:
            // 1. Send OTP logic (simulated or backend)
            // 2. Navigate to OTP screen with data

            // We'll pass data to OTP screen to finalize registration there
            router.push({
                pathname: "/otp",
                params: {
                    name,
                    email,
                    phone,
                    contacts: JSON.stringify(validContacts)
                }
            });

        } catch (error: any) {
            console.log('Registration error:', error);
            Alert.alert("Error", "Failed to initiate registration.");
        }
    };

    return (
        <ScrollView contentContainerStyle={styles.scrollContainer}>
            <View style={styles.container}>
                <Text style={styles.title}>SHE-GUARD</Text>
                <Text style={styles.subtitle}>Complete Your Registration</Text>

                <Text style={styles.sectionHeader}>Personal Details</Text>
                <TextInput
                    style={styles.input}
                    placeholder="Full Name"
                    value={name}
                    onChangeText={setName}
                />

                <TextInput
                    style={styles.input}
                    placeholder="Email Address"
                    value={email}
                    onChangeText={setEmail}
                    keyboardType="email-address"
                    autoCapitalize="none"
                />

                <TextInput
                    style={styles.input}
                    placeholder="Mobile Number"
                    keyboardType="phone-pad"
                    value={phone}
                    onChangeText={setPhone}
                />

                <Text style={styles.sectionHeader}>Emergency Contacts (Optional)</Text>
                <Text style={styles.helperText}>Add trusted contacts now or later in dashboard.</Text>
                {contacts.map((contact, index) => (
                    <View key={contact.id} style={styles.contactContainer}>
                        <Text style={styles.contactTitle}>Contact {index + 1}</Text>
                        <TextInput
                            style={styles.input}
                            placeholder="Name"
                            value={contact.name}
                            onChangeText={(text) => handleContactChange(contact.id, "name", text)}
                        />
                        <TextInput
                            style={styles.input}
                            placeholder="Phone Number"
                            keyboardType="phone-pad"
                            value={contact.phone}
                            onChangeText={(text) => handleContactChange(contact.id, "phone", text)}
                        />
                        {contacts.length > 1 && (
                            <TouchableOpacity onPress={() => removeContact(contact.id)} style={styles.removeButton}>
                                <Text style={styles.removeButtonText}>Remove</Text>
                            </TouchableOpacity>
                        )}
                    </View>
                ))}

                {contacts.length < 3 && (
                    <TouchableOpacity style={styles.addButton} onPress={addContact}>
                        <Text style={styles.addButtonText}>+ Add Another Contact</Text>
                    </TouchableOpacity>
                )}

                <TouchableOpacity style={styles.button} onPress={handleRegister}>
                    <Text style={styles.buttonText}>Send OTP & Verify</Text>
                </TouchableOpacity>

            </View>
        </ScrollView>
    );
};

export default RegistrationScreen;

const styles = StyleSheet.create({
    scrollContainer: {
        flexGrow: 1,
        backgroundColor: "#f5f7fa",
        paddingVertical: 20,
    },
    container: {
        flex: 1,
        justifyContent: "center",
        paddingHorizontal: 30,
    },
    title: {
        fontSize: 28,
        fontWeight: "bold",
        textAlign: "center",
        marginBottom: 10,
        color: "#6A0DAD",
    },
    subtitle: {
        fontSize: 16,
        textAlign: "center",
        marginBottom: 20,
        color: "#555",
    },
    sectionHeader: {
        fontSize: 18,
        fontWeight: "600",
        marginTop: 15,
        marginBottom: 5,
        color: "#333",
    },
    helperText: {
        fontSize: 12,
        color: "#777",
        marginBottom: 10,
    },
    input: {
        height: 50,
        borderWidth: 1,
        borderColor: "#ccc",
        borderRadius: 10,
        paddingHorizontal: 15,
        marginBottom: 10,
        backgroundColor: "#fff",
    },
    contactContainer: {
        marginBottom: 15,
        padding: 10,
        backgroundColor: "#fff",
        borderRadius: 10,
        borderWidth: 1,
        borderColor: "#eee",
    },
    contactTitle: {
        fontSize: 14,
        fontWeight: "bold",
        marginBottom: 8,
        color: "#6A0DAD",
    },
    addButton: {
        paddingVertical: 10,
        alignItems: "center",
        marginBottom: 15,
        borderWidth: 1,
        borderColor: "#6A0DAD",
        borderRadius: 10,
        borderStyle: "dashed",
    },
    addButtonText: {
        color: "#6A0DAD",
        fontWeight: "bold",
    },
    removeButton: {
        marginTop: 5,
        alignItems: "flex-end",
    },
    removeButtonText: {
        color: "red",
        fontSize: 12,
    },
    button: {
        backgroundColor: "#6A0DAD",
        paddingVertical: 15,
        borderRadius: 10,
        alignItems: "center",
        marginTop: 10,
        marginBottom: 20,
    },
    buttonText: {
        color: "#fff",
        fontSize: 16,
        fontWeight: "bold",
    },
});
