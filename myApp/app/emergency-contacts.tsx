import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, FlatList, Alert, ScrollView } from 'react-native';
import { router } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Contacts from 'expo-contacts';
import Input from '../components/Input';
import Button from '../components/Button';
import api from '../services/api';
import { NativeModules, Platform, PermissionsAndroid } from 'react-native';

const { DirectSmsModule } = NativeModules;

interface Contact {
    id: string;
    name: string;
    phone: string;
}

const MAX_CONTACTS = 3;

export default function EmergencyContacts() {
    const [name, setName] = useState('');
    const [phone, setPhone] = useState('');
    const [contacts, setContacts] = useState<Contact[]>([]);
    const [customMessage, setCustomMessage] = useState('');
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        loadData();
    }, []);

    const loadData = async () => {
        try {
            const savedContacts = await AsyncStorage.getItem('emergency_contacts');
            const savedMessage = await AsyncStorage.getItem('emergency_message');
            if (savedContacts) {
                setContacts(JSON.parse(savedContacts));
            }
            if (savedMessage) {
                setCustomMessage(savedMessage);
            }
        } catch (error) {
            console.error('Failed to load data', error);
        } finally {
            setLoading(false);
        }
    };

    const saveData = async (newContacts: Contact[], newMessage: string) => {
        try {
            await AsyncStorage.setItem('emergency_contacts', JSON.stringify(newContacts));
            await AsyncStorage.setItem('emergency_message', newMessage);
        } catch (error) {
            console.error('Failed to save data', error);
            Alert.alert('Error', 'Failed to save data locally.');
        }
    };

    const pickContact = async () => {
        const { status } = await Contacts.requestPermissionsAsync();
        if (status === 'granted') {
            const { data } = await Contacts.getContactsAsync({
                fields: [Contacts.Fields.PhoneNumbers],
            });

            if (data.length > 0) {
                // For a real app, we'd use presentContactPickerAsync if available or a custom modal list
                // presentContactPickerAsync is available on generic expo-contacts?
                // Actually, expo-contacts doesn't have a UI picker built-in for all platforms easily in managed workflow without detach sometimes, 
                // but checking docs: `Contacts.presentContactPickerAsync` works on iOS and Android.
                try {
                    const contact = await Contacts.presentContactPickerAsync();
                    if (contact) {
                        if (contact.phoneNumbers && contact.phoneNumbers.length > 0) {
                            setName(contact.name || '');
                            // basic cleanup
                            let number = contact.phoneNumbers[0].number || '';
                            setPhone(number);
                        } else {
                            Alert.alert('No Phone Data', 'The selected contact does not have a phone number.');
                        }
                    }
                } catch (e) {
                    console.log("Picker cancelled or failed", e);
                }
            } else {
                Alert.alert("No Contacts", "No contacts found on this device.");
            }
        } else {
            Alert.alert('Permission Denied', 'Permission to access contacts is required.');
        }
    };

    const addContact = () => {
        if (!name || !phone) {
            Alert.alert('Error', 'Please select a contact first.');
            return;
        }

        if (contacts.length >= MAX_CONTACTS) {
            Alert.alert('Limit Reached', `You can only add up to ${MAX_CONTACTS} emergency contacts.`);
            return;
        }

        const newContact = { id: Date.now().toString(), name, phone };
        const updatedContacts = [...contacts, newContact];
        setContacts(updatedContacts);
        setName('');
        setPhone('');
        saveData(updatedContacts, customMessage); // Auto-save on add
    };

    const removeContact = (id: string) => {
        const updatedContacts = contacts.filter(c => c.id !== id);
        setContacts(updatedContacts);
        saveData(updatedContacts, customMessage); // Auto-save on remove
    };

    const handleSave = async () => {
        if (Platform.OS === 'android') {
            try {
                const granted = await PermissionsAndroid.request(
                    PermissionsAndroid.PERMISSIONS.SEND_SMS,
                    {
                        title: 'SMS Permission',
                        message: 'Need to send the sms automatically to three trusted contacts when SOS is triggered.',
                        buttonNeutral: 'Ask Me Later',
                        buttonNegative: 'Cancel',
                        buttonPositive: 'OK',
                    }
                );
                if (granted !== PermissionsAndroid.RESULTS.GRANTED) {
                    Alert.alert('Permission Denied', 'Automatic direct SMS will not function. You will have to send manually in emergencies.');
                }
            } catch (err) {
                console.warn(err);
            }
        }

        await saveData(contacts, customMessage);

        // Sync with Native for Shadow Mode automation
        if (Platform.OS === 'android' && DirectSmsModule) {
            DirectSmsModule.setEmergencyContacts(JSON.stringify(contacts), customMessage);
        }

        // Sync with backend (optional/if needed as per original code)
        try {
            // We'll attempt to sync but won't block the user if it fails, as local persistence is key
            await api.post('/emergency-contacts', { contacts, message: customMessage }).catch(err => console.log("Backend sync failed, but local saved"));
        } catch (e) {
            // ignore
        }

        Alert.alert('Success', 'Emergency set up saved!');
        router.back();
    };

    if (loading) return <View style={styles.container}><Text>Loading...</Text></View>;

    return (
        <ScrollView style={styles.container}>
            <Text style={styles.title}>Emergency Setup</Text>
            <Text style={styles.subtitle}>Add up to 3 trusted contacts and a custom message.</Text>

            <View style={styles.section}>
                <Text style={styles.sectionTitle}>1. Add Contact ({contacts.length}/{MAX_CONTACTS})</Text>

                {name ? (
                    <View style={styles.selectedContact}>
                        <Text style={styles.selectedLabel}>Selected:</Text>
                        <Text style={styles.contactName}>{name}</Text>
                        <Text style={styles.contactPhone}>{phone}</Text>
                        <Button title="Change" onPress={pickContact} variant="outline" style={{ marginTop: 5, padding: 5, height: 30 }} />
                    </View>
                ) : (
                    <Button
                        title="Select from Contacts"
                        onPress={pickContact}
                        disabled={contacts.length >= MAX_CONTACTS}
                    />
                )}

                <View style={{ height: 10 }} />

                <Button
                    title={contacts.length >= MAX_CONTACTS ? "Limit Reached" : "Add to Emergency List"}
                    onPress={addContact}
                    variant="secondary"
                    disabled={contacts.length >= MAX_CONTACTS || !name}
                />
            </View>

            <View style={styles.section}>
                <Text style={styles.sectionTitle}>2. Your Contacts</Text>
                {contacts.length === 0 ? (
                    <Text style={styles.emptyText}>No contacts added yet.</Text>
                ) : (
                    contacts.map((item) => (
                        <View key={item.id} style={styles.contactItem}>
                            <View>
                                <Text style={styles.contactName}>{item.name}</Text>
                                <Text style={styles.contactPhone}>{item.phone}</Text>
                            </View>
                            <Button title="Remove" onPress={() => removeContact(item.id)} variant="outline" style={{ width: 80, height: 35, padding: 0 }} />
                        </View>
                    ))
                )}
            </View>

            <View style={styles.section}>
                <Text style={styles.sectionTitle}>3. Custom SOS Message</Text>
                <Input
                    placeholder="E.g., I am in danger, please help! (Location will be shared automatically)"
                    value={customMessage}
                    onChangeText={(text) => {
                        setCustomMessage(text);
                    }}
                    multiline
                />
            </View>

            <Button title="Save & Returns" onPress={handleSave} style={{ marginTop: 20, marginBottom: 40 }} />
        </ScrollView>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        padding: 20,
        backgroundColor: '#fff',
    },
    title: {
        fontSize: 24,
        fontWeight: 'bold',
        marginBottom: 5,
    },
    subtitle: {
        fontSize: 14,
        color: '#666',
        marginBottom: 20,
    },
    section: {
        marginBottom: 25,
        paddingBottom: 15,
        borderBottomWidth: 1,
        borderBottomColor: '#eee',
    },
    sectionTitle: {
        fontSize: 18,
        fontWeight: '600',
        marginBottom: 10,
        marginTop: 5,
        color: '#333',
    },
    emptyText: {
        color: '#999',
        fontStyle: 'italic',
        marginBottom: 10,
    },
    contactItem: {
        padding: 15,
        borderRadius: 8,
        backgroundColor: '#f8f9fa',
        marginBottom: 10,
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    contactName: {
        fontWeight: 'bold',
        fontSize: 16,
    },
    contactPhone: {
        color: '#666',
    },
    selectedContact: {
        backgroundColor: '#f0f8ff',
        padding: 15,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: '#b0d4ff',
        marginBottom: 10,
    },
    selectedLabel: {
        fontSize: 12,
        color: '#666',
        marginBottom: 4,
        textTransform: 'uppercase',
        fontWeight: 'bold',
    },
});
