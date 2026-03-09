import { Platform, NativeModules, PermissionsAndroid, Linking, Alert } from 'react-native';

const { DirectSmsModule } = NativeModules;

/**
 * Sends SOS SMS to multiple contacts.
 * - Tries DirectSmsModule (native build) first for fully automatic SMS.
 * - Falls back to Linking.openURL('sms:...') when running in Expo Go.
 */
export async function sendSOSSms(
    contacts: { id: string; name: string; phone: string }[],
    messageBody: string
): Promise<void> {
    if (contacts.length === 0) {
        Alert.alert("No Contacts", "Please add emergency contacts first.");
        return;
    }

    const phoneNumbers = contacts.map((c) => c.phone);

    // --- Strategy 1: Native DirectSmsModule (fully automatic, no user interaction) ---
    if (Platform.OS === 'android' && DirectSmsModule) {
        try {
            const granted = await PermissionsAndroid.request(
                PermissionsAndroid.PERMISSIONS.SEND_SMS
            );
            if (granted === PermissionsAndroid.RESULTS.GRANTED) {
                DirectSmsModule.sendDirectSmsToMultiple(phoneNumbers, messageBody);
                console.log("[SOS] Automatic SMS sent via DirectSmsModule");
                return;
            } else {
                console.warn("[SOS] SMS permission denied, falling back to Linking.");
            }
        } catch (err) {
            console.warn("[SOS] DirectSmsModule error, falling back to Linking.", err);
        }
    }

    // --- Strategy 2: Fallback using Linking (opens SMS app pre-filled) ---
    try {
        const numbersJoined = phoneNumbers.join(',');
        const encodedBody = encodeURIComponent(messageBody);
        const smsUrl =
            Platform.OS === 'android'
                ? `sms:${numbersJoined}?body=${encodedBody}`
                : `sms:${numbersJoined}&body=${encodedBody}`;

        const canOpen = await Linking.canOpenURL(smsUrl);
        if (canOpen) {
            await Linking.openURL(smsUrl);
            console.log("[SOS] SMS app opened via Linking fallback");
        } else {
            Alert.alert("Error", "Unable to open SMS app on this device.");
        }
    } catch (err) {
        console.error("[SOS] Failed to open SMS via Linking", err);
        Alert.alert("Error", "Could not send SOS SMS.");
    }
}
