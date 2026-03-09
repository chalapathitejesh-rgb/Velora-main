import React from 'react';
import { View, Text, StyleSheet } from 'react-native';

export const PROVIDER_GOOGLE = 'google';

export const Circle = () => null;
export const Marker = () => null;

const MapView = ({ children, style }: any) => {
    return (
        <View style={[style, styles.container]}>
            <Text style={styles.text}>Map View is not available on web.</Text>
            <Text style={styles.subText}>Please use a mobile device to see the risk map.</Text>
            {children}
        </View>
    );
};

const styles = StyleSheet.create({
    container: {
        backgroundColor: '#e9ecef',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 20,
    },
    text: {
        fontSize: 18,
        fontWeight: 'bold',
        color: '#666',
        textAlign: 'center',
    },
    subText: {
        fontSize: 14,
        color: '#999',
        textAlign: 'center',
        marginTop: 8,
    },
});

export default MapView;
