"""
Safe Routes Router
Uses Google Maps Geocoding, Places, and Directions APIs to provide
real geocoding, place autocomplete, and safe route calculation.
"""
import os
import requests
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from dotenv import load_dotenv

load_dotenv()

router = APIRouter(tags=["Safe Routes"])

MAPBOX_ACCESS_TOKEN = os.getenv("MAPBOX_ACCESS_TOKEN", "")

# ─── Request/Response Schemas ────────────────────────────────────

class GeocodeRequest(BaseModel):
    address: str

class AutocompleteRequest(BaseModel):
    input: str
    latitude: float | None = None
    longitude: float | None = None

class SafeRouteRequest(BaseModel):
    origin_lat: float
    origin_lng: float
    dest_lat: float
    dest_lng: float
    mode: str = "walking"  # walking, driving, transit


# ─── Helpers ─────────────────────────────────────────────────────

MAPBOX_BASE = "https://api.mapbox.com"

# Mapbox returns route geometry directly as GeoJSON or polyline strings compatible
# with standard decoders. In our case, we will request GeoJSON for simplicity and avoid manual decoding
# if Mapbox Directions API supports `geometries=geojson` -- which it does.


def _format_duration(seconds: int) -> str:
    mins = round(seconds / 60)
    if mins < 60:
        return f"{mins} min"
    hrs = mins // 60
    rem = mins % 60
    return f"{hrs}h {rem}m"


def _format_distance(meters: int) -> str:
    if meters < 1000:
        return f"{meters} m"
    return f"{meters / 1000:.1f} km"


def _safety_score_from_places(places: list[dict]) -> dict:
    """Calculate safety metrics from nearby Mapbox POIs."""
    police_count = 0
    hospital_count = 0
    crowded_count = 0
    lit_count = 0

    for p in places:
        # Mapbox places include poi categories in `properties.maki` or `properties.category`
        properties = p.get("properties", {})
        category = properties.get("category", "").lower()
        maki = properties.get("maki", "")

        if "police" in category or maki == "police":
            police_count += 1
        if "hospital" in category or "doctor" in category or maki in ["hospital", "doctor"]:
            hospital_count += 1
        if any(t in category for t in ["mall", "bus", "train", "transit", "restaurant", "cafe", "supermarket", "store"]) or \
           maki in ["shop", "grocery", "bus", "train"]:
            crowded_count += 1
        if any(t in category for t in ["gas", "atm", "bank", "convenience", "pharmacy"]) or \
           maki in ["fuel", "bank", "pharmacy"]:
            lit_count += 1

    # Score: 0-100
    score = min(100, 40 + police_count * 10 + hospital_count * 8 +
                crowded_count * 3 + lit_count * 2)

    lighting_pct = min(100, 30 + lit_count * 8 + crowded_count * 5)

    crowd_density = "Low"
    if crowded_count >= 5:
        crowd_density = "High"
    elif crowded_count >= 2:
        crowd_density = "Medium"

    return {
        "safety_score": score,
        "lighting_percent": lighting_pct,
        "crowd_density": crowd_density,
        "police_stations_nearby": police_count,
        "risk_zones_avoided": max(0, 3 - police_count),
    }


def _nearby_search(lat: float, lng: float, radius: int = 1000,
                   place_type: str | None = None) -> list[dict]:
    """Search for nearby POIs using Mapbox Geocoding API."""
    # Mapbox doesn't have a direct 'nearby' place search like Google, 
    # but we can use Geocoding API with proximity and category filters
    params = {
        "proximity": f"{lng},{lat}", # Mapbox uses lng,lat
        "types": "poi",
        "access_token": MAPBOX_ACCESS_TOKEN,
        "limit": 10
    }
    
    # We map our safety types to rough search queries since Mapbox category filtering 
    # v5 is sometimes limited depending on the token/tier. We'll rely on text search near proximity
    query = place_type if place_type else "establishment"
    
    resp = requests.get(
        f"{MAPBOX_BASE}/geocoding/v5/mapbox.places/{query}.json",
        params=params,
        timeout=10,
    )
    
    if resp.status_code != 200:
        print(f"Mapbox Places API error: {resp.status_code} — {resp.text}")
        return []

    data = resp.json()
    return data.get("features", [])


# ─── Endpoints ───────────────────────────────────────────────────

@router.post("/geocode")
def geocode(req: GeocodeRequest):
    """Convert a text address/place name to lat/lng using mock data."""
    return {
        "latitude": 13.0827,
        "longitude": 80.2707,
        "formatted_address": req.address,
    }


@router.post("/place-autocomplete")
def place_autocomplete(req: AutocompleteRequest):
    """Get autocomplete suggestions using mock data."""
    predictions = [
        {"description": f"{req.input} Street, City Center", "place_id": "mock_1"},
        {"description": f"{req.input} Avenue, Suburb", "place_id": "mock_2"},
        {"description": f"{req.input} Road, Tech Park", "place_id": "mock_3"},
    ]
    return {"predictions": predictions}


@router.post("/safe-routes")
def safe_routes(req: SafeRouteRequest):
    """
    Calculate safe routes using mock data.
    """
    # Simple mocked route based on origin and destination
    def generate_points(start_lat, start_lng, end_lat, end_lng, num, curve=0):
        points = []
        for i in range(num + 1):
            fraction = i / num
            import math
            lat = start_lat + (end_lat - start_lat) * fraction + (math.sin(fraction * math.pi) * curve)
            lng = start_lng + (end_lng - start_lng) * fraction - (math.sin(fraction * math.pi) * curve)
            points.append({"latitude": lat, "longitude": lng})
        return points

    routes = [
        {
            "id": "mock_safest",
            "name": "Safest Route",
            "type": "safest",
            "color": "#4CAF50",
            "safetyScore": 92,
            "estimatedTime": "15 min",
            "distance": "1.2 km",
            "lightingPercent": 85,
            "crowdDensity": "High",
            "riskZonesAvoided": 2,
            "policeStationsNearby": 1,
            "coordinates": generate_points(req.origin_lat, req.origin_lng, req.dest_lat, req.dest_lng, 20, 0.002),
            "directions": [
                {"instruction": "Head north", "distance": "500m", "duration": "5 min", "maneuver": "straight", "icon": "⬆️", "roadName": "Main St"},
                {"instruction": "Turn right", "distance": "700m", "duration": "10 min", "maneuver": "right", "icon": "➡️", "roadName": "Safe Ave"}
            ],
        },
        {
            "id": "mock_fastest",
            "name": "Fastest Route",
            "type": "fastest",
            "color": "#F44336",
            "safetyScore": 75,
            "estimatedTime": "12 min",
            "distance": "1.0 km",
            "lightingPercent": 60,
            "crowdDensity": "Medium",
            "riskZonesAvoided": 0,
            "policeStationsNearby": 0,
            "coordinates": generate_points(req.origin_lat, req.origin_lng, req.dest_lat, req.dest_lng, 20, -0.001),
            "directions": [
                {"instruction": "Head north", "distance": "300m", "duration": "3 min", "maneuver": "straight", "icon": "⬆️", "roadName": "Main St"},
                {"instruction": "Turn left", "distance": "700m", "duration": "9 min", "maneuver": "left", "icon": "⬅️", "roadName": "Quick Rd"}
            ],
        }
    ]

    safetyMarkers = [
        {"id": "m1", "latitude": req.origin_lat + 0.003, "longitude": req.origin_lng + 0.002, "type": "well_lit", "label": "💡", "description": "Well Lit"},
        {"id": "m2", "latitude": req.dest_lat - 0.002, "longitude": req.dest_lng - 0.003, "type": "police_station", "label": "🚔", "description": "Police Hub"}
    ]

    return {
        "routes": routes,
        "safetyMarkers": safetyMarkers,
    }
