import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
    View, Text, StyleSheet, TextInput, TouchableOpacity,
    ScrollView, SafeAreaView, ActivityIndicator, Alert, Dimensions, Platform, FlatList,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import MapView, { Marker, Polyline, PROVIDER_GOOGLE } from '../components/MapView';
import {
    calculateSafeRoutes, geocodeDestination, getAutocompleteSuggestions,
    RouteOption, SafetyMarker, RoutePoint, DirectionStep, AutocompletePrediction,
} from '../services/SafeRouteService';

const { width } = Dimensions.get('window');

export default function SafeRouteScreen() {
    const router = useRouter();
    const mapRef = useRef<any>(null);

    const [userLocation, setUserLocation] = useState<RoutePoint | null>(null);
    const [destination, setDestination] = useState('');
    const [loading, setLoading] = useState(true);
    const [calculating, setCalculating] = useState(false);

    const [routes, setRoutes] = useState<RouteOption[]>([]);
    const [safetyMarkers, setSafetyMarkers] = useState<SafetyMarker[]>([]);
    const [selectedRoute, setSelectedRoute] = useState<string | null>(null);
    const [showResults, setShowResults] = useState(false);
    const [showDirections, setShowDirections] = useState(false);

    // Autocomplete state
    const [suggestions, setSuggestions] = useState<AutocompletePrediction[]>([]);
    const [showSuggestions, setShowSuggestions] = useState(false);
    const autocompleteTimer = useRef<any>(null);

    // Get user location on mount
    useEffect(() => {
        (async () => {
            const { status } = await Location.requestForegroundPermissionsAsync();
            if (status !== 'granted') {
                Alert.alert('Permission Denied', 'Location permission is required for safe route detection.');
                setLoading(false);
                return;
            }

            const loc = await Location.getCurrentPositionAsync({});
            setUserLocation({
                latitude: loc.coords.latitude,
                longitude: loc.coords.longitude,
            });
            setLoading(false);
        })();
    }, []);

    // Debounced autocomplete
    const handleDestinationChange = useCallback((text: string) => {
        setDestination(text);

        // Clear previous timer
        if (autocompleteTimer.current) {
            clearTimeout(autocompleteTimer.current);
        }

        if (text.length < 2) {
            setSuggestions([]);
            setShowSuggestions(false);
            return;
        }

        // Debounce: wait 400ms before calling API
        autocompleteTimer.current = setTimeout(async () => {
            try {
                const results = await getAutocompleteSuggestions(text, userLocation || undefined);
                setSuggestions(results);
                setShowSuggestions(results.length > 0);
            } catch (e) {
                console.log('Autocomplete error', e);
            }
        }, 400);
    }, [userLocation]);

    const handleSelectSuggestion = (suggestion: AutocompletePrediction) => {
        setDestination(suggestion.description);
        setSuggestions([]);
        setShowSuggestions(false);
    };

    const handleFindSafeRoute = async () => {
        if (!destination.trim()) {
            Alert.alert('Enter Destination', 'Please enter a destination to find safe routes.');
            return;
        }
        if (!userLocation) {
            Alert.alert('Location Error', 'Could not get your current location.');
            return;
        }

        setCalculating(true);
        setShowSuggestions(false);

        try {
            // 1. Geocode the destination text to get real lat/lng
            const geocoded = await geocodeDestination(destination.trim());
            const destPoint: RoutePoint = {
                latitude: geocoded.latitude,
                longitude: geocoded.longitude,
            };

            // Update destination text with formatted address
            setDestination(geocoded.formatted_address);

            // 2. Calculate safe routes using Google Directions + Places
            const result = await calculateSafeRoutes(userLocation, destPoint);
            setRoutes(result.routes);
            setSafetyMarkers(result.safetyMarkers);
            setSelectedRoute(result.routes.length > 0 ? result.routes[0].id : null);
            setShowResults(true);

            // Fit map to show all routes
            if (mapRef.current && result.routes.length > 0) {
                const allPoints = result.routes.flatMap(r => r.coordinates);
                mapRef.current.fitToCoordinates(allPoints, {
                    edgePadding: { top: 80, right: 40, bottom: 300, left: 40 },
                    animated: true,
                });
            }
        } catch (error: any) {
            console.error('Route calculation error:', error);
            const msg = error?.message || 'Failed to calculate routes. Please try again.';
            Alert.alert('Error', msg);
        } finally {
            setCalculating(false);
        }
    };

    const getMarkerEmoji = (type: SafetyMarker['type']) => {
        switch (type) {
            case 'well_lit': return '💡';
            case 'crowded': return '👥';
            case 'police_station': return '🚔';
            case 'risk_zone': return '⚠️';
        }
    };

    const getSafetyColor = (score: number) => {
        if (score >= 80) return '#4CAF50';
        if (score >= 60) return '#FF9800';
        return '#F44336';
    };

    const selectedRouteData = routes.find(r => r.id === selectedRoute);

    if (loading) {
        return (
            <View style={styles.centerContainer}>
                <ActivityIndicator size="large" color="#6A0DAD" />
                <Text style={styles.loadingText}>Getting your location...</Text>
            </View>
        );
    }

    return (
        <SafeAreaView style={styles.container}>
            {/* Header */}
            <View style={styles.header}>
                <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
                    <Ionicons name="arrow-back" size={24} color="#333" />
                </TouchableOpacity>
                <Text style={styles.headerTitle}>Smart Safe Route</Text>
                <View style={styles.aiBadge}>
                    <Text style={styles.aiBadgeText}>AI</Text>
                </View>
            </View>

            {/* Search Bar */}
            <View style={styles.searchContainer}>
                <View style={styles.searchRow}>
                    <View style={styles.originDot} />
                    <Text style={styles.originText}>Your Location</Text>
                </View>
                <View style={styles.searchDivider} />
                <View style={styles.searchRow}>
                    <View style={styles.destDot} />
                    <TextInput
                        style={styles.searchInput}
                        placeholder="Enter destination..."
                        placeholderTextColor="#999"
                        value={destination}
                        onChangeText={handleDestinationChange}
                        returnKeyType="search"
                        onSubmitEditing={handleFindSafeRoute}
                    />
                </View>

                {/* Autocomplete Suggestions Dropdown */}
                {showSuggestions && (
                    <View style={styles.suggestionsContainer}>
                        {suggestions.map((item, index) => (
                            <TouchableOpacity
                                key={item.place_id || index}
                                style={[
                                    styles.suggestionItem,
                                    index < suggestions.length - 1 && styles.suggestionBorder,
                                ]}
                                onPress={() => handleSelectSuggestion(item)}
                            >
                                <Ionicons name="location-outline" size={16} color="#6A0DAD" />
                                <Text style={styles.suggestionText} numberOfLines={2}>
                                    {item.description}
                                </Text>
                            </TouchableOpacity>
                        ))}
                    </View>
                )}

                <TouchableOpacity
                    style={[styles.findButton, calculating && styles.findButtonDisabled]}
                    onPress={handleFindSafeRoute}
                    disabled={calculating}
                >
                    {calculating ? (
                        <ActivityIndicator color="#fff" size="small" />
                    ) : (
                        <>
                            <MaterialCommunityIcons name="shield-search" size={18} color="#fff" />
                            <Text style={styles.findButtonText}>Find Safe Routes</Text>
                        </>
                    )}
                </TouchableOpacity>
            </View>

            {/* Map */}
            <View style={styles.mapContainer}>
                {userLocation && (
                    <MapView
                        ref={mapRef}
                        style={styles.map}
                        provider={PROVIDER_GOOGLE}
                        initialRegion={{
                            latitude: userLocation.latitude,
                            longitude: userLocation.longitude,
                            latitudeDelta: 0.02,
                            longitudeDelta: 0.02,
                        }}
                        showsUserLocation={true}
                    >
                        {/* Route Polylines */}
                        {routes.map((route) => (
                            <Polyline
                                key={route.id}
                                coordinates={route.coordinates}
                                strokeColor={route.id === selectedRoute ? route.color : route.color + '50'}
                                strokeWidth={route.id === selectedRoute ? 5 : 3}
                                lineDashPattern={route.type === 'fastest' ? [10, 5] : undefined}
                            />
                        ))}

                        {/* Safety Markers */}
                        {showResults && safetyMarkers.map((marker) => (
                            <Marker
                                key={marker.id}
                                coordinate={{ latitude: marker.latitude, longitude: marker.longitude }}
                                title={marker.description}
                                description={
                                    marker.type === 'well_lit' ? 'Well-lit area — safer at night' :
                                        marker.type === 'crowded' ? 'Crowded area — more people around' :
                                            marker.type === 'police_station' ? 'Police station nearby' :
                                                'Risk zone — consider avoiding'
                                }
                            >
                                <View style={styles.markerContainer}>
                                    <Text style={styles.markerEmoji}>{getMarkerEmoji(marker.type)}</Text>
                                </View>
                            </Marker>
                        ))}

                        {/* Destination Marker */}
                        {showResults && routes.length > 0 && (
                            <Marker
                                coordinate={routes[0].coordinates[routes[0].coordinates.length - 1]}
                                title="Destination"
                            >
                                <View style={styles.destMarker}>
                                    <Ionicons name="flag" size={20} color="#fff" />
                                </View>
                            </Marker>
                        )}
                    </MapView>
                )}

                {/* Legend overlay */}
                {showResults && (
                    <View style={styles.legend}>
                        <View style={styles.legendRow}>
                            <Text style={styles.legendEmoji}>💡</Text>
                            <Text style={styles.legendLabel}>Well-Lit</Text>
                        </View>
                        <View style={styles.legendRow}>
                            <Text style={styles.legendEmoji}>👥</Text>
                            <Text style={styles.legendLabel}>Crowded</Text>
                        </View>
                        <View style={styles.legendRow}>
                            <Text style={styles.legendEmoji}>🚔</Text>
                            <Text style={styles.legendLabel}>Police</Text>
                        </View>
                        <View style={styles.legendRow}>
                            <Text style={styles.legendEmoji}>⚠️</Text>
                            <Text style={styles.legendLabel}>Risk</Text>
                        </View>
                    </View>
                )}
            </View>

            {/* Route Cards */}
            {showResults && (
                <View style={styles.routeCardsContainer}>
                    <ScrollView
                        horizontal
                        showsHorizontalScrollIndicator={false}
                        contentContainerStyle={styles.routeCardsScroll}
                    >
                        {routes.map((route) => (
                            <TouchableOpacity
                                key={route.id}
                                style={[
                                    styles.routeCard,
                                    selectedRoute === route.id && styles.routeCardSelected,
                                    { borderLeftColor: route.color },
                                ]}
                                onPress={() => setSelectedRoute(route.id)}
                            >
                                {/* Route Header */}
                                <View style={styles.routeCardHeader}>
                                    <Text style={styles.routeName}>{route.name}</Text>
                                    <View style={[styles.scoreBadge, { backgroundColor: getSafetyColor(route.safetyScore) }]}>
                                        <Text style={styles.scoreText}>{route.safetyScore}</Text>
                                    </View>
                                </View>

                                {/* Route Meta */}
                                <View style={styles.routeMeta}>
                                    <Text style={styles.routeMetaText}>🕐 {route.estimatedTime}</Text>
                                    <Text style={styles.routeMetaText}>📏 {route.distance}</Text>
                                </View>

                                {/* Safety Stats */}
                                <View style={styles.safetyStats}>
                                    <View style={styles.statRow}>
                                        <Text style={styles.statLabel}>💡 Lighting</Text>
                                        <View style={styles.statBarBg}>
                                            <View style={[styles.statBarFill, { width: `${route.lightingPercent}%`, backgroundColor: getSafetyColor(route.lightingPercent) }]} />
                                        </View>
                                        <Text style={styles.statValue}>{route.lightingPercent}%</Text>
                                    </View>
                                    <View style={styles.statRow}>
                                        <Text style={styles.statLabel}>👥 Crowd</Text>
                                        <Text style={[styles.statValue, {
                                            color: route.crowdDensity === 'High' ? '#4CAF50' :
                                                route.crowdDensity === 'Medium' ? '#FF9800' : '#F44336'
                                        }]}>{route.crowdDensity}</Text>
                                    </View>
                                    <View style={styles.statRow}>
                                        <Text style={styles.statLabel}>🛡️ Risks Avoided</Text>
                                        <Text style={styles.statValue}>{route.riskZonesAvoided}</Text>
                                    </View>
                                    <View style={styles.statRow}>
                                        <Text style={styles.statLabel}>🚔 Police Nearby</Text>
                                        <Text style={styles.statValue}>{route.policeStationsNearby}</Text>
                                    </View>
                                </View>

                                {/* Select Button */}
                                {selectedRoute === route.id && (
                                    <TouchableOpacity
                                        style={[styles.startNavBtn, { backgroundColor: route.color }]}
                                        onPress={() => {
                                            Alert.alert(
                                                'Route Selected',
                                                `Starting navigation on ${route.name} (Safety: ${route.safetyScore}/100)`,
                                                [{ text: 'Start Journey', onPress: () => router.push('/journey') }]
                                            );
                                        }}
                                    >
                                        <Ionicons name="navigate" size={16} color="#fff" />
                                        <Text style={styles.startNavText}>Start Navigation</Text>
                                    </TouchableOpacity>
                                )}
                            </TouchableOpacity>
                        ))}
                    </ScrollView>
                </View>
            )}

            {/* Directions Panel */}
            {showDirections && selectedRouteData && (
                <View style={styles.directionsPanel}>
                    <View style={styles.directionsPanelHeader}>
                        <Text style={styles.directionsPanelTitle}>📍 Directions — {selectedRouteData.name}</Text>
                        <TouchableOpacity onPress={() => setShowDirections(false)}>
                            <Ionicons name="close-circle" size={24} color="#999" />
                        </TouchableOpacity>
                    </View>
                    <ScrollView style={styles.directionsScroll} showsVerticalScrollIndicator={false}>
                        {selectedRouteData.directions.map((step: DirectionStep, index: number) => (
                            <View key={index} style={styles.directionStep}>
                                <View style={styles.stepIconContainer}>
                                    <Text style={styles.stepIcon}>{step.icon}</Text>
                                    {index < selectedRouteData.directions.length - 1 && (
                                        <View style={styles.stepLine} />
                                    )}
                                </View>
                                <View style={styles.stepContent}>
                                    <Text style={styles.stepInstruction}>{step.instruction}</Text>
                                    <View style={styles.stepMeta}>
                                        <Text style={styles.stepDistance}>{step.distance}</Text>
                                        {step.roadName ? (
                                            <Text style={styles.stepRoad}>• {step.roadName}</Text>
                                        ) : null}
                                    </View>
                                </View>
                            </View>
                        ))}
                    </ScrollView>
                </View>
            )}

            {/* Directions Toggle Button */}
            {showResults && selectedRouteData && !showDirections && (
                <TouchableOpacity
                    style={styles.directionsToggle}
                    onPress={() => setShowDirections(true)}
                >
                    <Ionicons name="list" size={18} color="#fff" />
                    <Text style={styles.directionsToggleText}>View Directions ({selectedRouteData.directions.length} steps)</Text>
                </TouchableOpacity>
            )}
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#fff',
    },
    centerContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: '#fff',
    },
    loadingText: {
        marginTop: 12,
        color: '#666',
        fontSize: 15,
    },

    // Header
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        padding: 15,
        borderBottomWidth: 1,
        borderBottomColor: '#eee',
    },
    backBtn: { marginRight: 12 },
    headerTitle: {
        fontSize: 20,
        fontWeight: 'bold',
        color: '#333',
        flex: 1,
    },
    aiBadge: {
        backgroundColor: '#6A0DAD',
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 12,
    },
    aiBadgeText: {
        color: '#fff',
        fontSize: 12,
        fontWeight: 'bold',
    },

    // Search
    searchContainer: {
        padding: 15,
        backgroundColor: '#f8f9fa',
        borderBottomWidth: 1,
        borderBottomColor: '#eee',
        zIndex: 10,
    },
    searchRow: {
        flexDirection: 'row',
        alignItems: 'center',
        marginVertical: 4,
    },
    originDot: {
        width: 10,
        height: 10,
        borderRadius: 5,
        backgroundColor: '#4CAF50',
        marginRight: 12,
    },
    destDot: {
        width: 10,
        height: 10,
        borderRadius: 5,
        backgroundColor: '#F44336',
        marginRight: 12,
    },
    originText: {
        fontSize: 14,
        color: '#666',
        fontStyle: 'italic',
    },
    searchDivider: {
        height: 1,
        backgroundColor: '#ddd',
        marginVertical: 6,
        marginLeft: 22,
    },
    searchInput: {
        flex: 1,
        fontSize: 15,
        color: '#333',
        borderBottomWidth: 1,
        borderBottomColor: '#ccc',
        paddingVertical: 4,
    },

    // Autocomplete suggestions
    suggestionsContainer: {
        backgroundColor: '#fff',
        borderRadius: 10,
        marginTop: 6,
        borderWidth: 1,
        borderColor: '#e0e0e0',
        elevation: 4,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.1,
        shadowRadius: 4,
    },
    suggestionItem: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 12,
        paddingHorizontal: 14,
    },
    suggestionBorder: {
        borderBottomWidth: 1,
        borderBottomColor: '#f0f0f0',
    },
    suggestionText: {
        fontSize: 14,
        color: '#333',
        marginLeft: 10,
        flex: 1,
    },

    findButton: {
        flexDirection: 'row',
        backgroundColor: '#6A0DAD',
        paddingVertical: 12,
        borderRadius: 10,
        alignItems: 'center',
        justifyContent: 'center',
        marginTop: 12,
    },
    findButtonDisabled: { opacity: 0.7 },
    findButtonText: {
        color: '#fff',
        fontWeight: 'bold',
        fontSize: 15,
        marginLeft: 8,
    },

    // Map
    mapContainer: {
        flex: 1,
    },
    map: {
        ...StyleSheet.absoluteFillObject,
    },
    markerContainer: {
        backgroundColor: 'rgba(255,255,255,0.9)',
        borderRadius: 20,
        padding: 4,
        elevation: 3,
    },
    markerEmoji: { fontSize: 18 },
    destMarker: {
        backgroundColor: '#F44336',
        borderRadius: 20,
        padding: 6,
        elevation: 5,
    },

    // Legend
    legend: {
        position: 'absolute',
        top: 10,
        right: 10,
        backgroundColor: 'rgba(255,255,255,0.95)',
        borderRadius: 10,
        padding: 8,
        elevation: 5,
    },
    legendRow: {
        flexDirection: 'row',
        alignItems: 'center',
        marginVertical: 2,
    },
    legendEmoji: { fontSize: 14, marginRight: 6 },
    legendLabel: { fontSize: 11, color: '#555' },

    // Route Cards
    routeCardsContainer: {
        backgroundColor: '#f8f9fa',
        borderTopWidth: 1,
        borderTopColor: '#eee',
        paddingVertical: 12,
    },
    routeCardsScroll: {
        paddingHorizontal: 12,
    },
    routeCard: {
        width: width * 0.72,
        backgroundColor: '#fff',
        borderRadius: 14,
        padding: 14,
        marginRight: 12,
        borderLeftWidth: 4,
        elevation: 3,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.1,
        shadowRadius: 4,
    },
    routeCardSelected: {
        elevation: 6,
        shadowOpacity: 0.2,
        borderWidth: 1,
        borderColor: '#6A0DAD22',
    },
    routeCardHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 8,
    },
    routeName: {
        fontSize: 16,
        fontWeight: 'bold',
        color: '#333',
    },
    scoreBadge: {
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 12,
    },
    scoreText: {
        color: '#fff',
        fontWeight: 'bold',
        fontSize: 14,
    },
    routeMeta: {
        flexDirection: 'row',
        marginBottom: 10,
    },
    routeMetaText: {
        fontSize: 13,
        color: '#777',
        marginRight: 15,
    },

    // Safety Stats
    safetyStats: {
        borderTopWidth: 1,
        borderTopColor: '#f0f0f0',
        paddingTop: 8,
    },
    statRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginVertical: 3,
    },
    statLabel: {
        fontSize: 12,
        color: '#666',
        flex: 1,
    },
    statBarBg: {
        flex: 1,
        height: 6,
        backgroundColor: '#eee',
        borderRadius: 3,
        marginHorizontal: 8,
    },
    statBarFill: {
        height: 6,
        borderRadius: 3,
    },
    statValue: {
        fontSize: 12,
        fontWeight: 'bold',
        color: '#333',
        minWidth: 40,
        textAlign: 'right',
    },

    // Start Nav Button
    startNavBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 10,
        borderRadius: 8,
        marginTop: 10,
    },
    startNavText: {
        color: '#fff',
        fontWeight: 'bold',
        fontSize: 14,
        marginLeft: 6,
    },

    // Directions Panel
    directionsPanel: {
        position: 'absolute',
        bottom: 0,
        left: 0,
        right: 0,
        backgroundColor: '#fff',
        borderTopLeftRadius: 20,
        borderTopRightRadius: 20,
        maxHeight: '60%',
        elevation: 10,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: -3 },
        shadowOpacity: 0.2,
        shadowRadius: 6,
        paddingBottom: 20,
    },
    directionsPanelHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        padding: 16,
        borderBottomWidth: 1,
        borderBottomColor: '#f0f0f0',
    },
    directionsPanelTitle: {
        fontSize: 16,
        fontWeight: 'bold',
        color: '#333',
        flex: 1,
    },
    directionsScroll: {
        paddingHorizontal: 16,
    },
    directionStep: {
        flexDirection: 'row',
        paddingVertical: 10,
    },
    stepIconContainer: {
        alignItems: 'center',
        width: 36,
        marginRight: 12,
    },
    stepIcon: {
        fontSize: 20,
    },
    stepLine: {
        width: 2,
        flex: 1,
        backgroundColor: '#e0e0e0',
        marginTop: 4,
        minHeight: 20,
    },
    stepContent: {
        flex: 1,
        paddingBottom: 6,
    },
    stepInstruction: {
        fontSize: 14,
        color: '#333',
        fontWeight: '500',
    },
    stepMeta: {
        flexDirection: 'row',
        marginTop: 3,
    },
    stepDistance: {
        fontSize: 12,
        color: '#999',
    },
    stepRoad: {
        fontSize: 12,
        color: '#777',
        marginLeft: 6,
    },

    // Directions Toggle
    directionsToggle: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: '#6A0DAD',
        paddingVertical: 12,
        paddingHorizontal: 20,
        borderRadius: 25,
        position: 'absolute',
        bottom: 200,
        alignSelf: 'center',
        elevation: 6,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.3,
        shadowRadius: 4,
    },
    directionsToggleText: {
        color: '#fff',
        fontWeight: 'bold',
        fontSize: 14,
        marginLeft: 8,
    },
});
