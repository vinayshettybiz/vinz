from fastapi import FastAPI, APIRouter, HTTPException, Depends, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
import httpx
from pathlib import Path
from pydantic import BaseModel, Field, EmailStr, validator
from typing import List, Optional
import uuid
from datetime import datetime, timezone, timedelta
import jwt
from passlib.context import CryptContext

# Setup logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# MongoDB connection
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

# External CRM Configuration
EXTERNAL_CRM_ENDPOINT = os.environ.get('EXTERNAL_CRM_ENDPOINT', 'https://album-sla-track.preview.emergentagent.com/api/clients/import')
EXTERNAL_CRM_API_KEY = os.environ.get('EXTERNAL_CRM_API_KEY', '')

# JWT Config
SECRET_KEY = os.environ.get('JWT_SECRET', 'lightbucket-secret-key-change-in-production')
ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_HOURS = 24

# Password hashing
pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")
security = HTTPBearer()

app = FastAPI(title="Lightbucket Productions API")
api_router = APIRouter(prefix="/api")

# ==================== CONSTANTS ====================

# Fixed Status Options
VALID_STATUSES = ["Potential", "Awaiting Advance", "Closed", "Lost"]

# Fixed Lost Reasons
VALID_LOST_REASONS = [
    "Budget issue",
    "Others are better",
    "Delayed follow-up",
    "Services not matching competitor",
    "Rude client / self rejected",
    "We are super busy – no bandwidth"
]

# Payment stages
PAYMENT_STAGES = ["Advance", "2nd Payment", "Final Payment"]

GST_RATE = 0.18

# ==================== QUOTE & RESOURCE ALLOCATION CONSTANTS ====================

# Event Types for Quote (user selects which events client needs coverage for)
QUOTE_EVENT_TYPES = [
    "Haldi",
    "Mehendi",
    "Sangeeth",
    "Cocktail",
    "Pellikutru",
    "Pellikuduku",
    "Wedding",
    "Reception",
    "Beegruoota",
]

# Resources that can be allocated per event
QUOTE_RESOURCES = [
    {"id": "photographers", "name": "Team of Photographers", "type": "count"},
    {"id": "videographers", "name": "Team of Videographers", "type": "count"},
    {"id": "drone", "name": "Drone", "type": "boolean"},
    {"id": "led_walls", "name": "LED Walls", "type": "boolean"},
    {"id": "live_stream", "name": "Live Stream", "type": "boolean"},
]

# Deliverables (for Quote - fully customizable)
DELIVERABLES_LIST = [
    {
        "id": "timeless_frames",
        "name": "Timeless Frames",
        "description": "Edited pictures, color-graded to perfection from the wedding festivities",
        "fields": [
            {"id": "photo_count", "label": "Number of Pictures", "type": "text", "placeholder": "e.g., 600-800"}
        ]
    },
    {
        "id": "cinematic_wedding_film",
        "name": "Cinematic Wedding Film",
        "description": "Cinematic film tailored to your love story, encompassing the whole event",
        "fields": [
            {"id": "duration", "label": "Film Duration", "type": "text", "placeholder": "e.g., 4-6 minutes"},
            {"id": "reels", "label": "Number of Reels", "type": "number", "placeholder": "e.g., 1"}
        ]
    },
    {
        "id": "full_feature_film",
        "name": "The Full Feature Film",
        "description": "A cinematic retelling of your celebration, capturing every nuance and emotion",
        "fields": [
            {"id": "duration", "label": "Film Duration", "type": "text", "placeholder": "e.g., 60+ minutes"}
        ]
    },
    {
        "id": "albums",
        "name": "Albums",
        "description": "Signature Lightbucket Productions album",
        "fields": [
            {"id": "photo_count", "label": "Number of Pictures", "type": "number", "placeholder": "e.g., 175"},
            {"id": "leaflets", "label": "Number of Leaflets", "type": "text", "placeholder": "e.g., 30-35"},
            {"id": "quantity", "label": "Number of Albums", "type": "number", "placeholder": "e.g., 1"}
        ]
    },
    {
        "id": "personalized_consultation",
        "name": "Personalized Consultation",
        "description": "Creative sessions with our Creative Director to plan your shoot",
        "fields": []
    },
    {
        "id": "secure_cloud_access",
        "name": "Secure Cloud Access",
        "description": "Exclusive and secure link to view all candid photographs and videos",
        "fields": []
    },
    {
        "id": "drone_coverage",
        "name": "Drone Coverage",
        "description": "Aerial drone shots of the venue and events",
        "fields": [
            {"id": "events", "label": "Events Covered", "type": "text", "placeholder": "e.g., Wedding, Reception"}
        ]
    },
    {
        "id": "live_streaming",
        "name": "Live Streaming",
        "description": "Live stream the event for remote guests",
        "fields": [
            {"id": "platform", "label": "Platform", "type": "text", "placeholder": "e.g., YouTube, Zoom"},
            {"id": "events", "label": "Events Covered", "type": "text", "placeholder": "e.g., Wedding"}
        ]
    },
    {
        "id": "led_wall",
        "name": "LED Wall",
        "description": "LED wall setup for photo/video display",
        "fields": [
            {"id": "size", "label": "Size", "type": "text", "placeholder": "e.g., 8x10 feet"},
            {"id": "events", "label": "Events", "type": "text", "placeholder": "e.g., Reception"}
        ]
    },
]

# ==================== PRODUCTION HANDOFF CONSTANTS ====================

# Services Offered Master List (for production handoff - final locked scope)
SERVICES_OFFERED_LIST = [
    {"id": "candid_photography", "name": "Candid Photography", "has_subfield": True, "subfield_label": "Number of photos promised", "subfield_type": "number"},
    {"id": "candid_videography", "name": "Candid Videography (Film)", "has_subfield": True, "subfield_label": "Duration", "subfield_type": "select", "subfield_options": ["8-10 minutes", "10-12 minutes"]},
    {"id": "traditional_photography", "name": "Traditional Photography", "has_subfield": False},
    {"id": "traditional_videography", "name": "Traditional Videography", "has_subfield": False},
    {"id": "reel_1", "name": "Reel - 1", "has_subfield": False},
    {"id": "reel_2", "name": "Reel - 2", "has_subfield": False},
    {"id": "trailer", "name": "Trailer", "has_subfield": False},
    {"id": "albums", "name": "Albums", "has_subfield": True, "subfield_label": "Quantity and size", "subfield_type": "text"},
    {"id": "drone", "name": "Drone", "has_subfield": False},
    {"id": "led_wall", "name": "LED Wall", "has_subfield": True, "subfield_label": "Size (e.g., 8×10)", "subfield_type": "text"},
    {"id": "spot_mixing", "name": "Spot Mixing", "has_subfield": False},
    {"id": "spot_editing", "name": "Spot Editing", "has_subfield": False},
    {"id": "facial_recognition", "name": "Facial Recognition", "has_subfield": False},
    {"id": "live_streaming", "name": "Live Streaming", "has_subfield": False},
]

# Event Types (extended list for production)
EVENT_TYPES = [
    "Haldi",
    "Mehendi",
    "Sangeeth",
    "Cocktail",
    "Pellikutru",
    "Pellikuduku",
    "Wedding",
    "Reception",
    "Beegruoota",
    "House Ritual",
    "Engagement",
    "House Entry",
    "Dinner Party",
    "Pre-Wedding",
    "House Warming",
    "Baby Shower",
]

# ==================== EXTERNAL CRM SYNC ====================

async def sync_client_to_external_crm(client_data: dict) -> dict:
    """
    Sync client details to external CRM when status changes to 'Closed'.
    Maps deliverables to services_offered format expected by the CRM.
    Includes deliverable details (photo count, duration, reels, etc.)
    """
    # Map deliverables to services_offered format
    services_offered = []
    deliverables = client_data.get("selected_deliverables", [])
    
    # Mapping from our deliverable IDs to CRM service names
    deliverable_to_service_map = {
        "timeless_frames": "Candid Photography",
        "cinematic_wedding_film": "Candid Film",
        "full_feature_film": "Feature Film",
        "albums": "Premium Album",
        "personalized_consultation": "Consultation",
        "secure_cloud_access": "Cloud Access",
        "drone_coverage": "Drone",
        "live_streaming": "Live Streaming",
        "led_wall": "LED Wall",
    }
    
    for d in deliverables:
        deliverable_id = d.get("id", "")
        deliverable_name = d.get("name", "")
        fields = d.get("fields", {})
        
        # Check if it's a custom deliverable
        if deliverable_id.startswith("custom_"):
            services_offered.append({
                "service_name": deliverable_name,
                "details": d.get("description", "")
            })
        else:
            # Map to CRM service name
            service_name = deliverable_to_service_map.get(deliverable_id, deliverable_name)
            
            # Build service with details based on deliverable type
            service_entry = {"service_name": service_name}
            
            # Add specific details based on deliverable type
            if deliverable_id == "timeless_frames":
                # Candid Photography - number of photos
                photo_count = fields.get("photo_count", "")
                if photo_count:
                    service_entry["quantity"] = str(photo_count)
                    service_entry["unit"] = "photos"
                    service_entry["details"] = f"{photo_count} edited photos"
            
            elif deliverable_id == "cinematic_wedding_film":
                # Candid Film - duration and reels
                duration = fields.get("duration", "")
                reels = fields.get("reels", "")
                details_parts = []
                if duration:
                    service_entry["duration"] = str(duration)
                    details_parts.append(f"{duration} minutes")
                if reels:
                    service_entry["reels_count"] = str(reels)
                    details_parts.append(f"{reels} reels")
                if details_parts:
                    service_entry["details"] = ", ".join(details_parts)
            
            elif deliverable_id == "full_feature_film":
                # Feature Film - duration
                duration = fields.get("duration", "")
                if duration:
                    service_entry["duration"] = str(duration)
                    service_entry["details"] = f"{duration} minutes feature film"
            
            elif deliverable_id == "albums":
                # Albums - photo count, leaflets, quantity
                photo_count = fields.get("photo_count", "")
                leaflets = fields.get("leaflets", "")
                quantity = fields.get("quantity", "")
                details_parts = []
                if photo_count:
                    service_entry["photo_count"] = str(photo_count)
                    details_parts.append(f"{photo_count} photos")
                if leaflets:
                    service_entry["leaflets"] = str(leaflets)
                    details_parts.append(f"{leaflets} leaflets")
                if quantity:
                    service_entry["quantity"] = str(quantity)
                    details_parts.append(f"{quantity} album(s)")
                if details_parts:
                    service_entry["details"] = ", ".join(details_parts)
            
            elif deliverable_id == "drone_coverage":
                # Drone - events covered
                events_covered = fields.get("events_covered", "")
                if events_covered:
                    service_entry["events_covered"] = str(events_covered)
                    service_entry["details"] = f"Events: {events_covered}"
            
            elif deliverable_id == "live_streaming":
                # Live Streaming - platform and events
                platform = fields.get("platform", "")
                events_covered = fields.get("events_covered", "")
                details_parts = []
                if platform:
                    service_entry["platform"] = str(platform)
                    details_parts.append(f"Platform: {platform}")
                if events_covered:
                    service_entry["events_covered"] = str(events_covered)
                    details_parts.append(f"Events: {events_covered}")
                if details_parts:
                    service_entry["details"] = ", ".join(details_parts)
            
            elif deliverable_id == "led_wall":
                # LED Wall - size and events
                size = fields.get("size", "")
                events_covered = fields.get("events_covered", "")
                details_parts = []
                if size:
                    service_entry["size"] = str(size)
                    details_parts.append(f"Size: {size}")
                if events_covered:
                    service_entry["events_covered"] = str(events_covered)
                    details_parts.append(f"Events: {events_covered}")
                if details_parts:
                    service_entry["details"] = ", ".join(details_parts)
            
            services_offered.append(service_entry)
        
        # Add reels as separate line items if specified
        if deliverable_id == "cinematic_wedding_film":
            reels_count = fields.get("reels", 0)
            if reels_count:
                try:
                    for i in range(int(reels_count)):
                        services_offered.append({
                            "service_name": f"Reel {i+1}",
                            "details": f"Social media reel #{i+1}"
                        })
                except:
                    pass
    
    # Build the CRM payload - NO PRICING DATA
    crm_payload = {
        "client_id": client_data.get("id"),
        "customer_name": client_data.get("customer_name", ""),
        "event_date": client_data.get("event_date", ""),
        "events": client_data.get("events", "Wedding"),
        "phone": client_data.get("phone", ""),
        "email": client_data.get("email", ""),
        "location": client_data.get("location", ""),
        "sales_agent_name": client_data.get("sales_agent_name", ""),
        "status": "Confirmed",
        "payment_pending": False,  # They've paid advance
        "services_offered": services_offered
    }
    
    # Send to external CRM
    try:
        async with httpx.AsyncClient(timeout=30.0) as http_client:
            response = await http_client.post(
                EXTERNAL_CRM_ENDPOINT,
                json=crm_payload,
                headers={
                    "Content-Type": "application/json",
                    "X-API-Key": EXTERNAL_CRM_API_KEY
                }
            )
            
            if response.status_code in [200, 201]:
                logger.info(f"Successfully synced client {client_data.get('id')} to external CRM")
                return {"success": True, "message": "Client synced to CRM", "crm_response": response.json()}
            else:
                logger.error(f"CRM sync failed: {response.status_code} - {response.text}")
                return {"success": False, "error": f"CRM returned {response.status_code}", "details": response.text}
    except Exception as e:
        logger.error(f"CRM sync error: {str(e)}")
        return {"success": False, "error": str(e)}

# Event-wise Services (for allocation matrix)
EVENT_SERVICES = [
    {"id": "candid_photography", "name": "Candid Photography"},
    {"id": "candid_videography", "name": "Candid Videography"},
    {"id": "traditional_photography", "name": "Traditional Photography"},
    {"id": "traditional_videography", "name": "Traditional Videography"},
    {"id": "drone", "name": "Drone"},
    {"id": "led_wall", "name": "LED Wall"},
    {"id": "live_streaming", "name": "Live Streaming"},
]

# ==================== MODELS ====================

class UserBase(BaseModel):
    username: str
    email: Optional[EmailStr] = None
    name: str
    role: str = "sales_agent"

class UserCreate(UserBase):
    password: str
    commission_type: Optional[str] = None
    commission_percentage: Optional[float] = None

class UserResponse(BaseModel):
    id: str
    username: str
    email: Optional[str] = None
    name: str
    role: str
    commission_type: Optional[str] = None
    commission_percentage: Optional[float] = None
    created_at: datetime

class UserUpdate(BaseModel):
    name: Optional[str] = None
    commission_type: Optional[str] = None
    commission_percentage: Optional[float] = None

class UserLogin(BaseModel):
    username: str
    password: str

class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserResponse

class PaymentCreate(BaseModel):
    client_id: str
    payment_stage: str
    amount_received: float
    mode_of_payment: str
    account_received_in: str
    date_received: str

class PaymentResponse(BaseModel):
    id: str
    client_id: str
    payment_stage: str
    amount_received: float
    mode_of_payment: str
    account_received_in: str
    date_received: str
    created_at: datetime

class AddOnCreate(BaseModel):
    client_id: str
    addon_type: str
    cost: float
    gst_applicable: bool = False
    added_date: str

class AddOnResponse(BaseModel):
    id: str
    client_id: str
    addon_type: str
    cost: float
    gst_applicable: bool
    added_date: str
    gst_amount: float
    total_cost: float
    created_at: datetime

# Quote Event with date and resource allocation
class QuoteEventCreate(BaseModel):
    event_type: str
    event_date: str
    venue: Optional[str] = None
    photographers: int = 0
    videographers: int = 0
    drone: bool = False
    led_walls: bool = False
    live_stream: bool = False

class QuoteEventResponse(BaseModel):
    id: str
    event_type: str
    event_date: str
    venue: Optional[str] = None
    photographers: int
    videographers: int
    drone: bool
    led_walls: bool
    live_stream: bool

# Selected deliverable in quote with dynamic fields
class SelectedDeliverable(BaseModel):
    id: str
    name: str
    description: Optional[str] = None
    fields: Optional[dict] = None  # Dynamic fields like { "photo_count": "700", "duration": "5 min" }
    customValue: Optional[str] = None  # Legacy support

class ClientCreate(BaseModel):
    customer_name: str
    event_date: str  # Primary event date (e.g., wedding date)
    events: str  # Legacy field - text description
    location: str
    venue: Optional[str] = None  # Venue name for quote
    email: EmailStr
    phone: str
    quoted_amount: float
    gst_applicable_amount: Optional[float] = 0  # GST is entered later when quote is closed
    lead_source: str
    quote_events: Optional[List[QuoteEventCreate]] = None  # Events with resource allocation
    selected_deliverables: Optional[List[SelectedDeliverable]] = None  # Deliverables selected in quote
    # Status always starts as Potential - not user selectable on creation

class ClientResponse(BaseModel):
    id: str
    customer_name: str
    event_date: str
    events: str
    location: str
    venue: Optional[str] = None
    email: str
    phone: str
    quoted_amount: float
    gst_applicable_amount: float
    gst_amount: float
    final_costing_with_gst: float
    total_project_value: float
    total_addons: float
    total_payments: float
    balance_amount: float
    net_receivable: float
    sales_agent_id: str
    sales_agent_name: str
    lead_source: str
    status: str
    lost_reason: Optional[str]
    production_approval: Optional[str]  # For "super busy" reason
    quote_locked: bool
    quote_events: Optional[List[dict]] = None  # Events with resource allocation
    selected_deliverables: Optional[List[dict]] = None  # Deliverables selected in quote
    production_notes: Optional[str] = None  # Notes for production team (mandatory before PDF download)
    created_at: datetime
    updated_at: datetime

class ClientUpdate(BaseModel):
    customer_name: Optional[str] = None
    event_date: Optional[str] = None
    events: Optional[str] = None
    location: Optional[str] = None
    venue: Optional[str] = None
    email: Optional[EmailStr] = None
    phone: Optional[str] = None
    quoted_amount: Optional[float] = None
    gst_applicable_amount: Optional[float] = None
    lead_source: Optional[str] = None
    status: Optional[str] = None
    lost_reason: Optional[str] = None
    production_approval: Optional[str] = None
    production_notes: Optional[str] = None
    quote_events: Optional[List[QuoteEventCreate]] = None
    selected_deliverables: Optional[List[SelectedDeliverable]] = None

class StatusChangeRequest(BaseModel):
    status: str
    lost_reason: Optional[str] = None
    production_approval: Optional[str] = None
    gst_applicable_amount: Optional[float] = None

class CRMImport(BaseModel):
    customer_name: str
    email: str
    phone: str
    event_date: str
    location: str
    events: str
    total_project_value: float
    sales_agent: str
    status: str = "Potential"

# ==================== PRODUCTION HANDOFF MODELS ====================

class ServiceOffered(BaseModel):
    service_id: str
    subfield_value: Optional[str] = None

class ServicesOfferedCreate(BaseModel):
    client_id: str
    services: List[ServiceOffered]

class ServicesOfferedResponse(BaseModel):
    id: str
    client_id: str
    services: List[dict]
    is_locked: bool
    locked_at: Optional[datetime] = None
    locked_by: Optional[str] = None
    created_at: datetime
    updated_at: datetime

class EventCreate(BaseModel):
    client_id: str
    event_date: str
    event_type: str
    special_requirements: Optional[str] = None

class EventResponse(BaseModel):
    id: str
    client_id: str
    event_date: str
    event_type: str
    special_requirements: Optional[str] = None
    created_at: datetime

class EventAllocationCreate(BaseModel):
    client_id: str
    event_id: str
    service_id: str
    quantity: int

class EventAllocationResponse(BaseModel):
    id: str
    client_id: str
    event_id: str
    service_id: str
    quantity: int
    created_at: datetime

class ProductionHandoffResponse(BaseModel):
    client_id: str
    services_offered: Optional[dict] = None
    events: List[dict] = []
    allocations: List[dict] = []
    is_locked: bool = False
    can_be_locked: bool = False

# ==================== AUTH HELPERS ====================

def create_access_token(data: dict):
    to_encode = data.copy()
    expire = datetime.now(timezone.utc) + timedelta(hours=ACCESS_TOKEN_EXPIRE_HOURS)
    to_encode.update({"exp": expire})
    return jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)

def verify_password(plain_password: str, hashed_password: str) -> bool:
    return pwd_context.verify(plain_password, hashed_password)

def hash_password(password: str) -> str:
    return pwd_context.hash(password)

async def get_current_user(credentials: HTTPAuthorizationCredentials = Depends(security)):
    try:
        token = credentials.credentials
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        user_id = payload.get("sub")
        if user_id is None:
            raise HTTPException(status_code=401, detail="Invalid token")
        user = await db.users.find_one({"id": user_id}, {"_id": 0})
        if user is None:
            raise HTTPException(status_code=401, detail="User not found")
        return user
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Token expired")
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=401, detail="Invalid token")

async def require_admin(current_user: dict = Depends(get_current_user)):
    if current_user.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Admin access required")
    return current_user

async def require_sales_agent(current_user: dict = Depends(get_current_user)):
    if current_user.get("role") != "sales_agent":
        raise HTTPException(status_code=403, detail="Sales agent access required")
    return current_user

# ==================== AUTH ENDPOINTS ====================

@api_router.post("/auth/login", response_model=TokenResponse)
async def login(credentials: UserLogin):
    user = await db.users.find_one({"username": credentials.username}, {"_id": 0})
    if not user or not verify_password(credentials.password, user["password"]):
        raise HTTPException(status_code=401, detail="Invalid username or password")
    
    access_token = create_access_token({"sub": user["id"], "role": user["role"]})
    user_response = UserResponse(
        id=user["id"],
        username=user["username"],
        email=user.get("email"),
        name=user["name"],
        role=user["role"],
        commission_type=user.get("commission_type"),
        commission_percentage=user.get("commission_percentage"),
        created_at=datetime.fromisoformat(user["created_at"]) if isinstance(user["created_at"], str) else user["created_at"]
    )
    return TokenResponse(access_token=access_token, user=user_response)

@api_router.get("/auth/me", response_model=UserResponse)
async def get_me(current_user: dict = Depends(get_current_user)):
    return UserResponse(
        id=current_user["id"],
        username=current_user["username"],
        email=current_user.get("email"),
        name=current_user["name"],
        role=current_user["role"],
        commission_type=current_user.get("commission_type"),
        commission_percentage=current_user.get("commission_percentage"),
        created_at=datetime.fromisoformat(current_user["created_at"]) if isinstance(current_user["created_at"], str) else current_user["created_at"]
    )

# ==================== USER ENDPOINTS ====================

@api_router.post("/users", response_model=UserResponse)
async def create_user(user: UserCreate, admin: dict = Depends(require_admin)):
    existing = await db.users.find_one({"username": user.username})
    if existing:
        raise HTTPException(status_code=400, detail="Username already exists")
    
    if user.role == "sales_agent":
        if not user.commission_type:
            raise HTTPException(status_code=400, detail="Commission type is required for sales agents")
        if user.commission_type == "percentage" and user.commission_percentage is None:
            raise HTTPException(status_code=400, detail="Commission percentage is required")
    
    user_id = str(uuid.uuid4())
    now = datetime.now(timezone.utc).isoformat()
    user_doc = {
        "id": user_id,
        "username": user.username,
        "email": user.email,
        "name": user.name,
        "role": user.role,
        "password": hash_password(user.password),
        "commission_type": user.commission_type if user.role == "sales_agent" else None,
        "commission_percentage": user.commission_percentage if user.commission_type == "percentage" else None,
        "created_at": now
    }
    await db.users.insert_one(user_doc)
    return UserResponse(
        id=user_id,
        username=user.username,
        email=user.email,
        name=user.name,
        role=user.role,
        commission_type=user_doc["commission_type"],
        commission_percentage=user_doc["commission_percentage"],
        created_at=datetime.fromisoformat(now)
    )

@api_router.get("/users", response_model=List[UserResponse])
async def get_users(current_user: dict = Depends(get_current_user)):
    # Only fetch users that have a username (filter out legacy records without username)
    users = await db.users.find({"username": {"$exists": True, "$ne": None}}, {"_id": 0, "password": 0}).to_list(1000)
    return [UserResponse(
        id=u["id"],
        username=u.get("username", ""),
        email=u.get("email"),
        name=u.get("name", "Unknown"),
        role=u.get("role", "sales_agent"),
        commission_type=u.get("commission_type"),
        commission_percentage=u.get("commission_percentage"),
        created_at=datetime.fromisoformat(u["created_at"]) if isinstance(u["created_at"], str) else u["created_at"]
    ) for u in users]

@api_router.put("/users/{user_id}", response_model=UserResponse)
async def update_user(user_id: str, update: UserUpdate, admin: dict = Depends(require_admin)):
    user = await db.users.find_one({"id": user_id}, {"_id": 0})
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    
    update_data = {k: v for k, v in update.model_dump().items() if v is not None}
    
    if "commission_type" in update_data:
        if update_data["commission_type"] == "percentage" and update_data.get("commission_percentage") is None:
            raise HTTPException(status_code=400, detail="Commission percentage required")
        if update_data["commission_type"] == "none":
            update_data["commission_percentage"] = None
    
    if update_data:
        await db.users.update_one({"id": user_id}, {"$set": update_data})
    
    updated = await db.users.find_one({"id": user_id}, {"_id": 0, "password": 0})
    return UserResponse(
        id=updated["id"],
        username=updated["username"],
        email=updated.get("email"),
        name=updated["name"],
        role=updated["role"],
        commission_type=updated.get("commission_type"),
        commission_percentage=updated.get("commission_percentage"),
        created_at=datetime.fromisoformat(updated["created_at"]) if isinstance(updated["created_at"], str) else updated["created_at"]
    )

@api_router.delete("/users/{user_id}")
async def delete_user(user_id: str, admin: dict = Depends(require_admin)):
    result = await db.users.delete_one({"id": user_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="User not found")
    return {"message": "User deleted"}

# ==================== CLIENT HELPERS ====================

async def calculate_client_totals(client_id: str, quoted_amount: float, gst_applicable_amount: float):
    gst_amount = gst_applicable_amount * GST_RATE
    final_costing_with_gst = gst_applicable_amount + gst_amount
    
    addons = await db.addons.find({"client_id": client_id}, {"_id": 0}).to_list(1000)
    addons_total = sum(a.get("cost", 0) for a in addons)
    addons_gst = sum(a.get("gst_amount", 0) for a in addons)
    
    total_project_value = quoted_amount + addons_total
    
    payments = await db.payments.find({"client_id": client_id}, {"_id": 0}).to_list(1000)
    total_payments = sum(p.get("amount_received", 0) for p in payments)
    
    total_gst = gst_amount + addons_gst
    balance_amount = total_project_value + total_gst - total_payments
    net_receivable = total_project_value - (total_payments - total_gst)
    
    return {
        "gst_amount": round(gst_amount, 2),
        "final_costing_with_gst": round(final_costing_with_gst, 2),
        "total_project_value": round(total_project_value, 2),
        "total_addons": round(addons_total, 2),
        "total_payments": round(total_payments, 2),
        "balance_amount": round(max(0, balance_amount), 2),
        "net_receivable": round(max(0, net_receivable), 2)
    }

def build_client_response(c: dict) -> ClientResponse:
    return ClientResponse(
        id=c["id"],
        customer_name=c["customer_name"],
        event_date=c["event_date"],
        events=c["events"],
        location=c["location"],
        venue=c.get("venue"),
        email=c["email"],
        phone=c["phone"],
        quoted_amount=c["quoted_amount"],
        gst_applicable_amount=c["gst_applicable_amount"],
        gst_amount=c.get("gst_amount", 0),
        final_costing_with_gst=c.get("final_costing_with_gst", 0),
        total_project_value=c.get("total_project_value", 0),
        total_addons=c.get("total_addons", 0),
        total_payments=c.get("total_payments", 0),
        balance_amount=c.get("balance_amount", 0),
        net_receivable=c.get("net_receivable", 0),
        sales_agent_id=c["sales_agent_id"],
        sales_agent_name=c["sales_agent_name"],
        lead_source=c["lead_source"],
        status=c["status"],
        lost_reason=c.get("lost_reason"),
        production_approval=c.get("production_approval"),
        quote_locked=c.get("quote_locked", False),
        quote_events=c.get("quote_events", []),
        selected_deliverables=c.get("selected_deliverables", []),
        created_at=datetime.fromisoformat(c["created_at"]) if isinstance(c["created_at"], str) else c["created_at"],
        updated_at=datetime.fromisoformat(c["updated_at"]) if isinstance(c["updated_at"], str) else c["updated_at"]
    )

# ==================== CLIENT ENDPOINTS ====================

@api_router.post("/clients", response_model=ClientResponse)
async def create_client(client: ClientCreate, current_user: dict = Depends(require_sales_agent)):
    """Create new client - always starts as Potential status"""
    client_id = str(uuid.uuid4())
    now = datetime.now(timezone.utc).isoformat()
    
    agent_id = current_user["id"]
    agent_name = current_user["name"]
    
    totals = await calculate_client_totals(client_id, client.quoted_amount, client.gst_applicable_amount)
    
    # Process quote events with resource allocation
    quote_events = []
    if client.quote_events:
        for event in client.quote_events:
            quote_events.append({
                "id": str(uuid.uuid4()),
                "event_type": event.event_type,
                "event_date": event.event_date,
                "venue": event.venue or client.venue or client.location,
                "photographers": event.photographers,
                "videographers": event.videographers,
                "drone": event.drone,
                "led_walls": event.led_walls,
                "live_stream": event.live_stream,
            })
    
    # Process selected deliverables with dynamic fields
    selected_deliverables = []
    if client.selected_deliverables:
        for d in client.selected_deliverables:
            selected_deliverables.append({
                "id": d.id,
                "name": d.name,
                "description": d.description,
                "fields": d.fields or {},
            })
    
    client_doc = {
        "id": client_id,
        "customer_name": client.customer_name,
        "event_date": client.event_date,
        "events": client.events,
        "location": client.location,
        "venue": client.venue,
        "email": client.email,
        "phone": client.phone,
        "quoted_amount": client.quoted_amount,
        "gst_applicable_amount": client.gst_applicable_amount,
        "sales_agent_id": agent_id,
        "sales_agent_name": agent_name,
        "lead_source": client.lead_source,
        "status": "Potential",  # Always starts as Potential
        "lost_reason": None,
        "production_approval": None,
        "quote_locked": False,  # Quote editable until Awaiting Advance
        "quote_events": quote_events,
        "selected_deliverables": selected_deliverables,
        "created_at": now,
        "updated_at": now,
        **totals
    }
    await db.clients.insert_one(client_doc)
    
    return build_client_response(client_doc)

@api_router.get("/clients", response_model=List[ClientResponse])
async def get_clients(status: Optional[str] = None, current_user: dict = Depends(get_current_user)):
    query = {}
    
    if current_user["role"] == "sales_agent":
        query["sales_agent_id"] = current_user["id"]
    
    if status:
        query["status"] = status
    
    clients = await db.clients.find(query, {"_id": 0}).to_list(1000)
    result = []
    for c in clients:
        totals = await calculate_client_totals(c["id"], c["quoted_amount"], c["gst_applicable_amount"])
        c.update(totals)
        await db.clients.update_one({"id": c["id"]}, {"$set": totals})
        result.append(build_client_response(c))
    return result

@api_router.get("/clients/{client_id}", response_model=ClientResponse)
async def get_client(client_id: str, current_user: dict = Depends(get_current_user)):
    client = await db.clients.find_one({"id": client_id}, {"_id": 0})
    if not client:
        raise HTTPException(status_code=404, detail="Client not found")
    
    if current_user["role"] == "sales_agent" and client["sales_agent_id"] != current_user["id"]:
        raise HTTPException(status_code=403, detail="Access denied")
    
    totals = await calculate_client_totals(client_id, client["quoted_amount"], client["gst_applicable_amount"])
    client.update(totals)
    await db.clients.update_one({"id": client_id}, {"$set": totals})
    
    return build_client_response(client)

@api_router.put("/clients/{client_id}", response_model=ClientResponse)
async def update_client(client_id: str, update: ClientUpdate, current_user: dict = Depends(require_sales_agent)):
    """Update client - Sales Agent only. Quote fields locked after Awaiting Advance."""
    client = await db.clients.find_one({"id": client_id}, {"_id": 0})
    if not client:
        raise HTTPException(status_code=404, detail="Client not found")
    
    if client["sales_agent_id"] != current_user["id"]:
        raise HTTPException(status_code=403, detail="Access denied")
    
    update_data = {k: v for k, v in update.model_dump().items() if v is not None}
    
    # Check if quote is locked (status is Awaiting Advance or beyond)
    if client.get("quote_locked", False):
        locked_fields = ["quoted_amount", "gst_applicable_amount", "quote_events", "selected_deliverables"]
        for field in locked_fields:
            if field in update_data:
                raise HTTPException(
                    status_code=400, 
                    detail=f"Cannot modify {field} - quote is locked after status moves to Awaiting Advance"
                )
    
    # Process quote_events if provided
    if "quote_events" in update_data and update_data["quote_events"]:
        quote_events = []
        for event in update_data["quote_events"]:
            event_dict = event if isinstance(event, dict) else event.model_dump()
            quote_events.append({
                "id": str(uuid.uuid4()),
                "event_type": event_dict["event_type"],
                "event_date": event_dict["event_date"],
                "venue": event_dict.get("venue") or client.get("venue") or client.get("location"),
                "photographers": event_dict.get("photographers", 0),
                "videographers": event_dict.get("videographers", 0),
                "drone": event_dict.get("drone", False),
                "led_walls": event_dict.get("led_walls", False),
                "live_stream": event_dict.get("live_stream", False),
            })
        update_data["quote_events"] = quote_events
    
    # Process selected_deliverables if provided
    if "selected_deliverables" in update_data and update_data["selected_deliverables"]:
        selected_deliverables = []
        for d in update_data["selected_deliverables"]:
            d_dict = d if isinstance(d, dict) else d.model_dump()
            selected_deliverables.append({
                "id": d_dict["id"],
                "name": d_dict.get("name", ""),
                "description": d_dict.get("description", ""),
                "fields": d_dict.get("fields", {}),
            })
        update_data["selected_deliverables"] = selected_deliverables
    
    # Don't allow direct status change through this endpoint
    if "status" in update_data:
        del update_data["status"]
    if "lost_reason" in update_data:
        del update_data["lost_reason"]
    if "production_approval" in update_data:
        del update_data["production_approval"]
    
    update_data["updated_at"] = datetime.now(timezone.utc).isoformat()
    
    await db.clients.update_one({"id": client_id}, {"$set": update_data})
    
    updated = await db.clients.find_one({"id": client_id}, {"_id": 0})
    totals = await calculate_client_totals(client_id, updated["quoted_amount"], updated["gst_applicable_amount"])
    updated.update(totals)
    await db.clients.update_one({"id": client_id}, {"$set": totals})
    
    return build_client_response(updated)

@api_router.post("/clients/{client_id}/status", response_model=ClientResponse)
async def change_client_status(client_id: str, request: StatusChangeRequest, current_user: dict = Depends(require_sales_agent)):
    """
    Change client status - Sales Agent only (Admin cannot change status)
    
    Workflow:
    - Potential → Awaiting Advance (quote closure) → locks quote fields
    - Awaiting Advance → Closed (after advance payment received)
    - Any status → Lost (with mandatory reason)
    """
    client = await db.clients.find_one({"id": client_id}, {"_id": 0})
    if not client:
        raise HTTPException(status_code=404, detail="Client not found")
    
    if client["sales_agent_id"] != current_user["id"]:
        raise HTTPException(status_code=403, detail="Access denied")
    
    current_status = client["status"]
    new_status = request.status
    
    # Validate status value
    if new_status not in VALID_STATUSES:
        raise HTTPException(status_code=400, detail=f"Invalid status. Must be one of: {', '.join(VALID_STATUSES)}")
    
    update_data = {"updated_at": datetime.now(timezone.utc).isoformat()}
    
    # Handle Lost status
    if new_status == "Lost":
        if not request.lost_reason:
            raise HTTPException(status_code=400, detail="Lost reason is mandatory")
        if request.lost_reason not in VALID_LOST_REASONS:
            raise HTTPException(status_code=400, detail=f"Invalid lost reason. Must be one of: {', '.join(VALID_LOST_REASONS)}")
        
        # Special case: "We are super busy" requires production approval
        if request.lost_reason == "We are super busy – no bandwidth":
            if not request.production_approval:
                raise HTTPException(
                    status_code=400, 
                    detail="Production Manager approval is required for 'We are super busy – no bandwidth' reason"
                )
            if request.production_approval not in ["Yes", "No"]:
                raise HTTPException(status_code=400, detail="Production approval must be 'Yes' or 'No'")
            update_data["production_approval"] = request.production_approval
        
        update_data["lost_reason"] = request.lost_reason
        update_data["status"] = "Lost"
    
    # Handle Potential → Awaiting Advance (Quote closure)
    elif new_status == "Awaiting Advance":
        if current_status != "Potential":
            raise HTTPException(status_code=400, detail="Can only move to 'Awaiting Advance' from 'Potential' status")
        
        # GST Applicable Amount is required when moving to Awaiting Advance
        if request.gst_applicable_amount is None:
            raise HTTPException(status_code=400, detail="GST Applicable Amount is required when closing the quote")
        
        # Calculate GST
        gst_amount = request.gst_applicable_amount * 0.18
        total_project_value = client["quoted_amount"] + gst_amount
        
        update_data["status"] = "Awaiting Advance"
        update_data["quote_locked"] = True  # Lock quote fields
        update_data["gst_applicable_amount"] = request.gst_applicable_amount
        update_data["gst_amount"] = gst_amount
        update_data["total_project_value"] = total_project_value
        update_data["balance_amount"] = total_project_value  # Full amount pending
        update_data["lost_reason"] = None
        update_data["production_approval"] = None
    
    # Handle Awaiting Advance → Closed (after advance payment)
    elif new_status == "Closed":
        if current_status != "Awaiting Advance":
            raise HTTPException(status_code=400, detail="Can only move to 'Closed' from 'Awaiting Advance' status (after advance payment)")
        
        # Check if advance payment exists
        advance_payment = await db.payments.find_one({"client_id": client_id, "payment_stage": "Advance"}, {"_id": 0})
        if not advance_payment:
            raise HTTPException(status_code=400, detail="Advance payment is mandatory before marking client as Closed")
        
        update_data["status"] = "Closed"
        update_data["lost_reason"] = None
        update_data["production_approval"] = None
    
    # Handle moving back to Potential (only from Lost)
    elif new_status == "Potential":
        if current_status not in ["Lost"]:
            raise HTTPException(status_code=400, detail="Can only move back to 'Potential' from 'Lost' status")
        update_data["status"] = "Potential"
        update_data["lost_reason"] = None
        update_data["production_approval"] = None
        update_data["quote_locked"] = False
    
    await db.clients.update_one({"id": client_id}, {"$set": update_data})
    
    updated = await db.clients.find_one({"id": client_id}, {"_id": 0})
    totals = await calculate_client_totals(client_id, updated["quoted_amount"], updated["gst_applicable_amount"])
    updated.update(totals)
    await db.clients.update_one({"id": client_id}, {"$set": totals})
    
    # Auto-sync to external CRM when status changes to "Closed"
    if new_status == "Closed":
        try:
            crm_result = await sync_client_to_external_crm(updated)
            if crm_result.get("success"):
                logger.info(f"Client {client_id} synced to external CRM successfully")
                # Store sync status
                await db.clients.update_one(
                    {"id": client_id}, 
                    {"$set": {"crm_synced": True, "crm_synced_at": datetime.now(timezone.utc)}}
                )
            else:
                logger.warning(f"Client {client_id} CRM sync failed: {crm_result.get('error')}")
                await db.clients.update_one(
                    {"id": client_id}, 
                    {"$set": {"crm_synced": False, "crm_sync_error": crm_result.get('error')}}
                )
        except Exception as e:
            logger.error(f"CRM sync exception for client {client_id}: {str(e)}")
    
    return build_client_response(updated)

# ==================== PAYMENT ENDPOINTS ====================

@api_router.post("/payments", response_model=PaymentResponse)
async def create_payment(payment: PaymentCreate, current_user: dict = Depends(require_sales_agent)):
    """
    Add payment - Sales Agent only
    
    Workflow rules:
    - Advance payment: Only allowed when status is 'Awaiting Advance'
    - 2nd/Final payments: Only allowed when status is 'Closed' (after advance)
    """
    client = await db.clients.find_one({"id": payment.client_id}, {"_id": 0})
    if not client:
        raise HTTPException(status_code=404, detail="Client not found")
    
    if client["sales_agent_id"] != current_user["id"]:
        raise HTTPException(status_code=403, detail="Access denied")
    
    current_status = client["status"]
    payment_stage = payment.payment_stage
    
    # Validate payment stage
    if payment_stage not in PAYMENT_STAGES:
        raise HTTPException(status_code=400, detail=f"Invalid payment stage. Must be one of: {', '.join(PAYMENT_STAGES)}")
    
    # Workflow validation
    if payment_stage == "Advance":
        if current_status != "Awaiting Advance":
            raise HTTPException(
                status_code=400, 
                detail="Advance payment can only be added when client status is 'Awaiting Advance'. Please close the quote first."
            )
        # Check if advance already exists
        existing_advance = await db.payments.find_one({"client_id": payment.client_id, "payment_stage": "Advance"})
        if existing_advance:
            raise HTTPException(status_code=400, detail="Advance payment already recorded for this client")
    
    elif payment_stage in ["2nd Payment", "Final Payment"]:
        if current_status != "Closed":
            raise HTTPException(
                status_code=400, 
                detail=f"{payment_stage} can only be added when client status is 'Closed'. Advance payment must be received first."
            )
    
    payment_id = str(uuid.uuid4())
    now = datetime.now(timezone.utc).isoformat()
    
    payment_doc = {
        "id": payment_id,
        "client_id": payment.client_id,
        "payment_stage": payment.payment_stage,
        "amount_received": payment.amount_received,
        "mode_of_payment": payment.mode_of_payment,
        "account_received_in": payment.account_received_in,
        "date_received": payment.date_received,
        "created_at": now
    }
    await db.payments.insert_one(payment_doc)
    
    return PaymentResponse(
        id=payment_doc["id"],
        client_id=payment_doc["client_id"],
        payment_stage=payment_doc["payment_stage"],
        amount_received=payment_doc["amount_received"],
        mode_of_payment=payment_doc["mode_of_payment"],
        account_received_in=payment_doc["account_received_in"],
        date_received=payment_doc["date_received"],
        created_at=datetime.fromisoformat(now)
    )

@api_router.get("/payments/{client_id}", response_model=List[PaymentResponse])
async def get_client_payments(client_id: str, current_user: dict = Depends(get_current_user)):
    client = await db.clients.find_one({"id": client_id}, {"_id": 0})
    if not client:
        raise HTTPException(status_code=404, detail="Client not found")
    
    if current_user["role"] == "sales_agent" and client["sales_agent_id"] != current_user["id"]:
        raise HTTPException(status_code=403, detail="Access denied")
    
    payments = await db.payments.find({"client_id": client_id}, {"_id": 0}).to_list(1000)
    return [PaymentResponse(
        id=p["id"],
        client_id=p["client_id"],
        payment_stage=p["payment_stage"],
        amount_received=p["amount_received"],
        mode_of_payment=p["mode_of_payment"],
        account_received_in=p["account_received_in"],
        date_received=p["date_received"],
        created_at=datetime.fromisoformat(p["created_at"]) if isinstance(p["created_at"], str) else p["created_at"]
    ) for p in payments]

# ==================== ADD-ON ENDPOINTS ====================

@api_router.post("/addons", response_model=AddOnResponse)
async def create_addon(addon: AddOnCreate, current_user: dict = Depends(require_sales_agent)):
    """Add add-on and validate totals"""
    client = await db.clients.find_one({"id": addon.client_id}, {"_id": 0})
    if not client:
        raise HTTPException(status_code=404, detail="Client not found")
    
    if client["sales_agent_id"] != current_user["id"]:
        raise HTTPException(status_code=403, detail="Access denied")
    
    addon_id = str(uuid.uuid4())
    now = datetime.now(timezone.utc).isoformat()
    
    gst_amount = addon.cost * GST_RATE if addon.gst_applicable else 0
    total_cost = addon.cost + gst_amount
    
    addon_doc = {
        "id": addon_id,
        "client_id": addon.client_id,
        "addon_type": addon.addon_type,
        "cost": addon.cost,
        "gst_applicable": addon.gst_applicable,
        "added_date": addon.added_date,
        "gst_amount": round(gst_amount, 2),
        "total_cost": round(total_cost, 2),
        "created_at": now
    }
    await db.addons.insert_one(addon_doc)
    
    # Update client totals
    totals = await calculate_client_totals(addon.client_id, client["quoted_amount"], client["gst_applicable_amount"])
    await db.clients.update_one({"id": addon.client_id}, {"$set": totals})
    
    return AddOnResponse(
        id=addon_doc["id"],
        client_id=addon_doc["client_id"],
        addon_type=addon_doc["addon_type"],
        cost=addon_doc["cost"],
        gst_applicable=addon_doc["gst_applicable"],
        added_date=addon_doc["added_date"],
        gst_amount=addon_doc["gst_amount"],
        total_cost=addon_doc["total_cost"],
        created_at=datetime.fromisoformat(now)
    )

@api_router.get("/addons/{client_id}", response_model=List[AddOnResponse])
async def get_client_addons(client_id: str, current_user: dict = Depends(get_current_user)):
    client = await db.clients.find_one({"id": client_id}, {"_id": 0})
    if not client:
        raise HTTPException(status_code=404, detail="Client not found")
    
    if current_user["role"] == "sales_agent" and client["sales_agent_id"] != current_user["id"]:
        raise HTTPException(status_code=403, detail="Access denied")
    
    addons = await db.addons.find({"client_id": client_id}, {"_id": 0}).to_list(1000)
    return [AddOnResponse(
        id=a["id"],
        client_id=a["client_id"],
        addon_type=a["addon_type"],
        cost=a["cost"],
        gst_applicable=a["gst_applicable"],
        added_date=a["added_date"],
        gst_amount=a["gst_amount"],
        total_cost=a["total_cost"],
        created_at=datetime.fromisoformat(a["created_at"]) if isinstance(a["created_at"], str) else a["created_at"]
    ) for a in addons]

# ==================== REPORTS ENDPOINTS ====================

@api_router.get("/reports/summary")
async def get_reports_summary(current_user: dict = Depends(get_current_user)):
    query = {}
    if current_user["role"] == "sales_agent":
        query["sales_agent_id"] = current_user["id"]
    
    clients = await db.clients.find(query, {"_id": 0}).to_list(1000)
    client_ids = [c["id"] for c in clients]
    
    total_collection = 0
    total_outstanding = 0  # Only from Closed clients
    
    for c in clients:
        totals = await calculate_client_totals(c["id"], c["quoted_amount"], c["gst_applicable_amount"])
        total_collection += totals["total_payments"]
        # Only count outstanding from Closed clients
        if c["status"] == "Closed":
            total_outstanding += totals["balance_amount"]
    
    # Calculate GST portion from actual payments received
    # GST is collected proportionally from each payment
    # Net Revenue = Total Collection - GST portion of collection
    total_gst_liability = 0
    total_project_value = 0
    
    for c in clients:
        if c["status"] in ["Awaiting Advance", "Closed"]:
            # Only count GST from confirmed deals
            total_gst_liability += c.get("gst_amount", 0)
            total_project_value += c.get("total_project_value", 0)
    
    # GST collected is proportional to payments received
    # If 50% of project value is collected, 50% of GST is collected
    if total_project_value > 0:
        collection_ratio = total_collection / total_project_value
        gst_collected = total_gst_liability * collection_ratio
    else:
        gst_collected = 0
    
    net_revenue = total_collection - gst_collected
    
    # Count by status
    status_counts = {s: 0 for s in VALID_STATUSES}
    for c in clients:
        if c["status"] in status_counts:
            status_counts[c["status"]] += 1
    
    # Calculate gross revenue (total project value of all closed clients)
    gross_revenue = sum(
        c.get("total_project_value", 0) 
        for c in clients 
        if c["status"] == "Closed"
    )
    
    # Calculate total commission payable (only for fully paid clients)
    total_commission_payable = 0
    if current_user["role"] == "admin":
        users = await db.users.find({"role": "sales_agent", "commission_type": "percentage"}, {"_id": 0}).to_list(1000)
        for user in users:
            if not user.get("commission_percentage"):
                continue
            agent_clients = [c for c in clients if c.get("sales_agent_id") == user["id"] and c["status"] == "Closed"]
            for c in agent_clients:
                # Check if fully paid
                if c.get("balance_amount", 1) <= 0:
                    net_value = c.get("total_project_value", 0) - c.get("gst_amount", 0)
                    total_commission_payable += net_value * (user["commission_percentage"] / 100)
    
    return {
        "total_collection": round(total_collection, 2),
        "gst_collected": round(gst_collected, 2),
        "net_revenue": round(max(0, net_revenue), 2),
        "gross_revenue": round(gross_revenue, 2),
        "outstanding_balance": round(total_outstanding, 2),
        "total_commission_payable": round(total_commission_payable, 2),
        "total_clients": len(clients),
        "potential_clients": status_counts.get("Potential", 0),
        "awaiting_advance_clients": status_counts.get("Awaiting Advance", 0),
        "closed_clients": status_counts.get("Closed", 0),
        "lost_clients": status_counts.get("Lost", 0)
    }

@api_router.get("/reports/monthly-sales")
async def get_monthly_sales(admin: dict = Depends(require_admin)):
    """Legacy endpoint - kept for compatibility"""
    clients = await db.clients.find({"status": "Closed"}, {"_id": 0}).to_list(1000)
    
    monthly = {}
    for c in clients:
        try:
            created = datetime.fromisoformat(c["created_at"]) if isinstance(c["created_at"], str) else c["created_at"]
            month_key = created.strftime("%Y-%m")
            if month_key not in monthly:
                monthly[month_key] = {"month": month_key, "revenue": 0, "deals": 0}
            monthly[month_key]["revenue"] += c.get("quoted_amount", 0)
            monthly[month_key]["deals"] += 1
        except:
            pass
    
    return sorted(monthly.values(), key=lambda x: x["month"])

# ==================== EVENT-BASED SALES REPORTS ====================

@api_router.get("/reports/event-sales")
async def get_event_based_sales(
    year: Optional[int] = None,
    month: Optional[int] = None,
    agent_id: Optional[str] = None,
    current_user: dict = Depends(get_current_user)
):
    """
    Event-Based Sales Report
    Sales calculated based on EVENT DATE, not payment date
    Only includes 'Closed' status clients (advance payment received = confirmed sale)
    Admin can see all agents, Sales Agent can only see their own data
    """
    query = {"status": "Closed"}
    
    # Role-based filtering
    if current_user["role"] == "sales_agent":
        # Sales agent can only see their own data
        query["sales_agent_id"] = current_user["id"]
    elif agent_id and agent_id != "all":
        # Admin can filter by specific agent
        query["sales_agent_id"] = agent_id
    
    clients = await db.clients.find(query, {"_id": 0}).to_list(1000)
    
    # Group by event date
    monthly_sales = {}
    yearly_sales = {}
    filtered_clients = []
    
    for c in clients:
        try:
            event_date_str = c.get("event_date", "")
            if not event_date_str:
                continue
            
            # Parse event date (YYYY-MM-DD format)
            event_date = datetime.strptime(event_date_str, "%Y-%m-%d")
            event_year = event_date.year
            event_month = event_date.month
            month_key = event_date.strftime("%Y-%m")
            year_key = str(event_year)
            
            # Apply filters
            if year and event_year != year:
                continue
            if month and event_month != month:
                continue
            
            quoted = c.get("quoted_amount", 0)
            gst_applicable = c.get("gst_applicable_amount", 0)
            gst_amount = gst_applicable * GST_RATE
            
            # Get addons
            addons = await db.addons.find({"client_id": c["id"]}, {"_id": 0}).to_list(100)
            addons_total = sum(a.get("cost", 0) for a in addons)
            addons_gst = sum(a.get("gst_amount", 0) for a in addons)
            
            total_project = quoted + addons_total
            total_gst = gst_amount + addons_gst
            
            # Monthly aggregation
            if month_key not in monthly_sales:
                monthly_sales[month_key] = {
                    "month": month_key,
                    "month_name": event_date.strftime("%B %Y"),
                    "gross_sales": 0,
                    "gst_collected": 0,
                    "net_sales": 0,
                    "balance": 0,
                    "deals_count": 0
                }
            monthly_sales[month_key]["gross_sales"] += total_project + total_gst
            monthly_sales[month_key]["gst_collected"] += total_gst
            monthly_sales[month_key]["net_sales"] += total_project
            monthly_sales[month_key]["balance"] += c.get("balance_amount", 0)
            monthly_sales[month_key]["deals_count"] += 1
            
            # Yearly aggregation
            if year_key not in yearly_sales:
                yearly_sales[year_key] = {
                    "year": year_key,
                    "gross_sales": 0,
                    "gst_collected": 0,
                    "net_sales": 0,
                    "deals_count": 0
                }
            yearly_sales[year_key]["gross_sales"] += total_project + total_gst
            yearly_sales[year_key]["gst_collected"] += total_gst
            yearly_sales[year_key]["net_sales"] += total_project
            yearly_sales[year_key]["deals_count"] += 1
            
            # Get balance amount
            balance_amount = c.get("balance_amount", 0)
            
            filtered_clients.append({
                "client_id": c["id"],
                "client_name": c["customer_name"],
                "event_date": event_date_str,
                "event_month": event_date.strftime("%B %Y"),
                "quoted_amount": round(quoted, 2),
                "addons_total": round(addons_total, 2),
                "total_project_value": round(total_project, 2),
                "gst_collected": round(total_gst, 2),
                "net_value": round(total_project, 2),
                "balance_amount": round(balance_amount, 2),
                "status": c.get("status", ""),
                "sales_agent": c.get("sales_agent_name", "")
            })
        except Exception as e:
            continue
    
    # Round all values
    for m in monthly_sales.values():
        m["gross_sales"] = round(m["gross_sales"], 2)
        m["gst_collected"] = round(m["gst_collected"], 2)
        m["net_sales"] = round(m["net_sales"], 2)
        m["balance"] = round(m["balance"], 2)
    
    for y in yearly_sales.values():
        y["gross_sales"] = round(y["gross_sales"], 2)
        y["gst_collected"] = round(y["gst_collected"], 2)
        y["net_sales"] = round(y["net_sales"], 2)
    
    return {
        "report_type": "Event-Based Sales",
        "description": "Sales calculated based on Event Date month & year",
        "filters_applied": {"year": year, "month": month, "agent_id": agent_id},
        "monthly_breakdown": sorted(monthly_sales.values(), key=lambda x: x["month"]),
        "yearly_breakdown": sorted(yearly_sales.values(), key=lambda x: x["year"]),
        "clients": filtered_clients,
        "totals": {
            "gross_sales": round(sum(m["gross_sales"] for m in monthly_sales.values()), 2),
            "gst_collected": round(sum(m["gst_collected"] for m in monthly_sales.values()), 2),
            "net_sales": round(sum(m["net_sales"] for m in monthly_sales.values()), 2),
            "total_balance": round(sum(m["balance"] for m in monthly_sales.values()), 2),
            "total_deals": len(filtered_clients)
        }
    }

# ==================== CASH FLOW REPORTS ====================

@api_router.get("/reports/cash-flow")
async def get_cash_flow_report(
    year: Optional[int] = None,
    month: Optional[int] = None,
    agent_id: Optional[str] = None,
    current_user: dict = Depends(get_current_user)
):
    """
    Cash Flow Report
    Money received based on PAYMENT DATE, not event date
    Admin can see all agents, Sales Agent can only see their own data
    """
    # Default to current month if not specified
    now = datetime.now(timezone.utc)
    target_year = year or now.year
    target_month = month or now.month
    
    # Get all payments
    payments = await db.payments.find({}, {"_id": 0}).to_list(10000)
    
    # Group by payment date
    monthly_cash = {}
    payment_breakdown = {"Advance": 0, "2nd Payment": 0, "Final Payment": 0}
    filtered_payments = []
    
    for p in payments:
        try:
            payment_date_str = p.get("date_received", "")
            if not payment_date_str:
                continue
            
            payment_date = datetime.strptime(payment_date_str, "%Y-%m-%d")
            payment_year = payment_date.year
            payment_month = payment_date.month
            month_key = payment_date.strftime("%Y-%m")
            
            # Get client info
            client = await db.clients.find_one({"id": p["client_id"]}, {"_id": 0})
            if not client:
                continue
            
            # Role-based filtering
            if current_user["role"] == "sales_agent":
                # Sales agent can only see their own data
                if client.get("sales_agent_id") != current_user["id"]:
                    continue
            elif agent_id and agent_id != "all":
                # Admin filtering by specific agent
                if client.get("sales_agent_id") != agent_id:
                    continue
            
            amount = p.get("amount_received", 0)
            stage = p.get("payment_stage", "")
            
            # Monthly aggregation
            if month_key not in monthly_cash:
                monthly_cash[month_key] = {
                    "month": month_key,
                    "month_name": payment_date.strftime("%B %Y"),
                    "total_received": 0,
                    "advances": 0,
                    "second_payments": 0,
                    "final_payments": 0,
                    "payment_count": 0
                }
            
            monthly_cash[month_key]["total_received"] += amount
            monthly_cash[month_key]["payment_count"] += 1
            
            if stage == "Advance":
                monthly_cash[month_key]["advances"] += amount
            elif stage == "2nd Payment":
                monthly_cash[month_key]["second_payments"] += amount
            elif stage == "Final Payment":
                monthly_cash[month_key]["final_payments"] += amount
            
            # Filter for specific month view
            if payment_year == target_year and payment_month == target_month:
                payment_breakdown[stage] = payment_breakdown.get(stage, 0) + amount
                filtered_payments.append({
                    "payment_id": p["id"],
                    "client_id": client["id"],
                    "client_name": client["customer_name"],
                    "event_date": client.get("event_date", ""),
                    "payment_stage": stage,
                    "amount": round(amount, 2),
                    "payment_date": payment_date_str,
                    "mode": p.get("mode_of_payment", ""),
                    "account": p.get("account_received_in", ""),
                    "sales_agent": client.get("sales_agent_name", "")
                })
        except Exception as e:
            continue
    
    # Round all values
    for m in monthly_cash.values():
        m["total_received"] = round(m["total_received"], 2)
        m["advances"] = round(m["advances"], 2)
        m["second_payments"] = round(m["second_payments"], 2)
        m["final_payments"] = round(m["final_payments"], 2)
    
    current_month_data = monthly_cash.get(f"{target_year}-{target_month:02d}", {
        "month": f"{target_year}-{target_month:02d}",
        "month_name": datetime(target_year, target_month, 1).strftime("%B %Y"),
        "total_received": 0,
        "advances": 0,
        "second_payments": 0,
        "final_payments": 0,
        "payment_count": 0
    })
    
    return {
        "report_type": "Cash Flow (Payments Received)",
        "description": "Money received based on Payment Date, not Event Date",
        "filters_applied": {"year": target_year, "month": target_month, "agent_id": agent_id},
        "current_month": current_month_data,
        "current_month_breakdown": {
            "advances": round(payment_breakdown.get("Advance", 0), 2),
            "second_payments": round(payment_breakdown.get("2nd Payment", 0), 2),
            "final_payments": round(payment_breakdown.get("Final Payment", 0), 2),
            "total": round(sum(payment_breakdown.values()), 2)
        },
        "monthly_trend": sorted(monthly_cash.values(), key=lambda x: x["month"]),
        "payments_detail": filtered_payments
    }

# ==================== ADVANCE TRACKING ====================

@api_router.get("/reports/advances")
async def get_advances_report(
    year: Optional[int] = None,
    month: Optional[int] = None,
    agent_id: Optional[str] = None,
    current_user: dict = Depends(get_current_user)
):
    """
    Advance Tracking Report
    Shows advances received with client and event details
    Admin can see all agents, Sales Agent can only see their own data
    """
    now = datetime.now(timezone.utc)
    target_year = year or now.year
    target_month = month or now.month
    
    # Get all advance payments
    payments = await db.payments.find({"payment_stage": "Advance"}, {"_id": 0}).to_list(10000)
    
    advances_list = []
    monthly_advances = {}
    
    for p in payments:
        try:
            payment_date_str = p.get("date_received", "")
            if not payment_date_str:
                continue
            
            payment_date = datetime.strptime(payment_date_str, "%Y-%m-%d")
            payment_year = payment_date.year
            payment_month = payment_date.month
            month_key = payment_date.strftime("%Y-%m")
            
            # Get client info
            client = await db.clients.find_one({"id": p["client_id"]}, {"_id": 0})
            if not client:
                continue
            
            # Role-based filtering
            if current_user["role"] == "sales_agent":
                # Sales agent can only see their own data
                if client.get("sales_agent_id") != current_user["id"]:
                    continue
            elif agent_id and agent_id != "all":
                # Admin filtering by specific agent
                if client.get("sales_agent_id") != agent_id:
                    continue
            
            amount = p.get("amount_received", 0)
            event_date_str = client.get("event_date", "")
            event_month = ""
            if event_date_str:
                try:
                    event_date = datetime.strptime(event_date_str, "%Y-%m-%d")
                    event_month = event_date.strftime("%B %Y")
                except:
                    pass
            
            # Monthly aggregation
            if month_key not in monthly_advances:
                monthly_advances[month_key] = {
                    "month": month_key,
                    "month_name": payment_date.strftime("%B %Y"),
                    "count": 0,
                    "total_amount": 0
                }
            monthly_advances[month_key]["count"] += 1
            monthly_advances[month_key]["total_amount"] += amount
            
            # Filter for specific month
            if payment_year == target_year and payment_month == target_month:
                advances_list.append({
                    "client_id": client["id"],
                    "client_name": client["customer_name"],
                    "event_date": event_date_str,
                    "event_month": event_month,
                    "advance_date": payment_date_str,
                    "advance_amount": round(amount, 2),
                    "quoted_amount": round(client.get("quoted_amount", 0), 2),
                    "mode": p.get("mode_of_payment", ""),
                    "account": p.get("account_received_in", ""),
                    "sales_agent": client.get("sales_agent_name", "")
                })
        except Exception as e:
            continue
    
    # Round values
    for m in monthly_advances.values():
        m["total_amount"] = round(m["total_amount"], 2)
    
    current_month_key = f"{target_year}-{target_month:02d}"
    current_month_data = monthly_advances.get(current_month_key, {
        "month": current_month_key,
        "month_name": datetime(target_year, target_month, 1).strftime("%B %Y"),
        "count": 0,
        "total_amount": 0
    })
    
    return {
        "report_type": "Advance Tracking",
        "description": "Advances received with event and client details",
        "filters_applied": {"year": target_year, "month": target_month, "agent_id": agent_id},
        "current_month_summary": {
            "month_name": current_month_data["month_name"],
            "advances_count": current_month_data["count"],
            "total_value": round(current_month_data["total_amount"], 2)
        },
        "advances_list": advances_list,
        "monthly_trend": sorted(monthly_advances.values(), key=lambda x: x["month"])
    }

# ==================== DASHBOARD SUMMARY WIDGETS ====================

@api_router.get("/reports/dashboard-widgets")
async def get_dashboard_widgets(current_user: dict = Depends(get_current_user)):
    """
    Dashboard Summary Widgets
    Separates Event-Based Sales from Cash Flow
    Admin sees company-wide, Sales Agent sees their own data
    """
    now = datetime.now(timezone.utc)
    current_year = now.year
    current_month = now.month
    current_month_key = f"{current_year}-{current_month:02d}"
    
    # Build query based on role
    client_query = {"status": "Closed"}
    all_client_query = {}
    if current_user["role"] == "sales_agent":
        client_query["sales_agent_id"] = current_user["id"]
        all_client_query["sales_agent_id"] = current_user["id"]
    
    # Get clients
    closed_clients = await db.clients.find(client_query, {"_id": 0}).to_list(1000)
    all_clients = await db.clients.find(all_client_query, {"_id": 0}).to_list(1000)
    
    # Event-Based Sales Calculations
    event_year_sales = 0
    event_year_gst = 0
    event_month_sales = 0
    event_month_gst = 0
    event_year_deals = 0
    event_month_deals = 0
    
    for c in closed_clients:
        try:
            event_date_str = c.get("event_date", "")
            if not event_date_str:
                continue
            
            event_date = datetime.strptime(event_date_str, "%Y-%m-%d")
            quoted = c.get("quoted_amount", 0)
            gst_applicable = c.get("gst_applicable_amount", 0)
            gst = gst_applicable * GST_RATE
            
            # Get addons
            addons = await db.addons.find({"client_id": c["id"]}, {"_id": 0}).to_list(100)
            addons_total = sum(a.get("cost", 0) for a in addons)
            addons_gst = sum(a.get("gst_amount", 0) for a in addons)
            
            total_value = quoted + addons_total
            total_gst = gst + addons_gst
            
            # Current year (event-based)
            if event_date.year == current_year:
                event_year_sales += total_value
                event_year_gst += total_gst
                event_year_deals += 1
            
            # Current month (event-based)
            if event_date.year == current_year and event_date.month == current_month:
                event_month_sales += total_value
                event_month_gst += total_gst
                event_month_deals += 1
        except:
            continue
    
    # Cash Flow Calculations (payment-date based)
    payments = await db.payments.find({}, {"_id": 0}).to_list(10000)
    
    cash_month_total = 0
    cash_month_advances = 0
    advances_count = 0
    
    # Get client IDs for the current user (if sales agent)
    agent_client_ids = None
    if current_user["role"] == "sales_agent":
        agent_client_ids = set(c["id"] for c in all_clients)
    
    for p in payments:
        try:
            # Filter by agent's clients if sales agent
            if agent_client_ids is not None and p.get("client_id") not in agent_client_ids:
                continue
                
            payment_date_str = p.get("date_received", "")
            if not payment_date_str:
                continue
            
            payment_date = datetime.strptime(payment_date_str, "%Y-%m-%d")
            amount = p.get("amount_received", 0)
            
            if payment_date.year == current_year and payment_date.month == current_month:
                cash_month_total += amount
                if p.get("payment_stage") == "Advance":
                    cash_month_advances += amount
                    advances_count += 1
        except:
            continue
    
    # Outstanding Balance (company-wide)
    total_outstanding = 0
    for c in all_clients:
        if c.get("status") != "Lost":
            total_outstanding += c.get("balance_amount", 0)
    
    return {
        "event_based_widgets": {
            "label": "Event-Based Sales",
            "description": "Sales calculated by Event Date",
            "current_year": {
                "year": current_year,
                "net_sales": round(event_year_sales, 2),
                "gst_collected": round(event_year_gst, 2),
                "gross_sales": round(event_year_sales + event_year_gst, 2),
                "deals_count": event_year_deals
            },
            "current_month": {
                "month_name": now.strftime("%B %Y"),
                "net_sales": round(event_month_sales, 2),
                "gst_collected": round(event_month_gst, 2),
                "gross_sales": round(event_month_sales + event_month_gst, 2),
                "deals_count": event_month_deals
            }
        },
        "cash_flow_widgets": {
            "label": "Cash Flow (Payments Received)",
            "description": "Money received by Payment Date",
            "current_month": {
                "month_name": now.strftime("%B %Y"),
                "total_received": round(cash_month_total, 2),
                "advances_received": round(cash_month_advances, 2),
                "advances_count": advances_count
            }
        },
        "outstanding_widget": {
            "label": "Outstanding Balance",
            "total_outstanding": round(total_outstanding, 2),
            "active_clients": len([c for c in all_clients if c.get("status") not in ["Lost"]])
        }
    }

@api_router.get("/reports/agent-performance")
async def get_agent_performance(admin: dict = Depends(require_admin)):
    users = await db.users.find({"role": "sales_agent"}, {"_id": 0, "password": 0}).to_list(1000)
    clients = await db.clients.find({}, {"_id": 0}).to_list(1000)
    
    performance = []
    for user in users:
        agent_clients = [c for c in clients if c.get("sales_agent_id") == user["id"]]
        leads = len(agent_clients)
        closed_clients = [c for c in agent_clients if c["status"] == "Closed"]
        closed = len(closed_clients)
        conversion = (closed / leads * 100) if leads > 0 else 0
        
        gross_revenue = sum(c.get("quoted_amount", 0) for c in closed_clients)
        gst_collected = sum(c.get("gst_applicable_amount", 0) * GST_RATE for c in closed_clients)
        net_revenue = gross_revenue
        
        total_received = 0
        for c in closed_clients:
            payments = await db.payments.find({"client_id": c["id"]}, {"_id": 0}).to_list(1000)
            total_received += sum(p.get("amount_received", 0) for p in payments)
        
        commission = 0
        if user.get("commission_type") == "percentage" and user.get("commission_percentage"):
            net_received = total_received - gst_collected
            commission = net_received * (user["commission_percentage"] / 100)
        
        outstanding = sum(c.get("balance_amount", 0) for c in agent_clients)
        
        performance.append({
            "agent_id": user["id"],
            "agent_name": user["name"],
            "leads_generated": leads,
            "deals_closed": closed,
            "conversion_rate": round(conversion, 1),
            "gross_revenue": round(gross_revenue, 2),
            "net_revenue": round(net_revenue, 2),
            "total_received": round(total_received, 2),
            "outstanding": round(outstanding, 2),
            "commission_type": user.get("commission_type"),
            "commission_percentage": user.get("commission_percentage"),
            "commission_earned": round(commission, 2)
        })
    
    return performance

@api_router.get("/reports/lead-sources")
async def get_lead_source_report(admin: dict = Depends(require_admin)):
    clients = await db.clients.find({}, {"_id": 0}).to_list(1000)
    
    sources = {}
    for c in clients:
        source = c.get("lead_source", "Other")
        if source not in sources:
            sources[source] = {"source": source, "leads": 0, "closed": 0, "revenue": 0}
        sources[source]["leads"] += 1
        if c["status"] == "Closed":
            sources[source]["closed"] += 1
            sources[source]["revenue"] += c.get("quoted_amount", 0)
    
    for s in sources.values():
        s["conversion_rate"] = round((s["closed"] / s["leads"] * 100) if s["leads"] > 0 else 0, 1)
    
    return list(sources.values())

@api_router.get("/reports/commission-summary")
async def get_commission_summary(admin: dict = Depends(require_admin)):
    """
    Commission summary - Commission is calculated on NET value (excluding GST)
    Commission is only earned when FULL PAYMENT is received (balance = 0)
    """
    users = await db.users.find({"role": "sales_agent"}, {"_id": 0, "password": 0}).to_list(1000)
    clients = await db.clients.find({"status": "Closed"}, {"_id": 0}).to_list(1000)
    
    total_commission_payable = 0
    agent_commissions = []
    
    for user in users:
        agent_clients = [c for c in clients if c.get("sales_agent_id") == user["id"]]
        
        # Calculate totals for this agent
        total_net_value = 0
        total_received = 0
        commission_earned = 0
        fully_paid_clients = []
        pending_clients = []
        
        for c in agent_clients:
            # Get payments for this client
            payments = await db.payments.find({"client_id": c["id"]}, {"_id": 0}).to_list(1000)
            client_received = sum(p.get("amount_received", 0) for p in payments)
            
            # Calculate net value (total project value - GST)
            total_project_value = c.get("total_project_value", 0)
            gst_amount = c.get("gst_amount", 0)
            net_value = total_project_value - gst_amount
            
            # Check if fully paid (balance = 0)
            balance = c.get("balance_amount", total_project_value - client_received)
            is_fully_paid = balance <= 0
            
            client_data = {
                "client_id": c["id"],
                "client_name": c["customer_name"],
                "event_date": c.get("event_date", ""),
                "total_project_value": round(total_project_value, 2),
                "gst_amount": round(gst_amount, 2),
                "net_value": round(net_value, 2),
                "amount_received": round(client_received, 2),
                "balance": round(balance, 2),
                "is_fully_paid": is_fully_paid,
                "commission": 0
            }
            
            total_received += client_received
            
            # Commission only on fully paid clients
            if is_fully_paid and user.get("commission_type") == "percentage" and user.get("commission_percentage"):
                client_commission = net_value * (user["commission_percentage"] / 100)
                client_data["commission"] = round(client_commission, 2)
                commission_earned += client_commission
                total_net_value += net_value
                fully_paid_clients.append(client_data)
            else:
                pending_clients.append(client_data)
        
        total_commission_payable += commission_earned
        
        agent_commissions.append({
            "agent_id": user["id"],
            "agent_name": user["name"],
            "commission_type": user.get("commission_type", "none"),
            "commission_percentage": user.get("commission_percentage"),
            "total_clients": len(agent_clients),
            "fully_paid_clients": len(fully_paid_clients),
            "pending_clients": len(pending_clients),
            "total_received": round(total_received, 2),
            "total_net_value": round(total_net_value, 2),
            "commission_earned": round(commission_earned, 2),
            "client_details": {
                "fully_paid": fully_paid_clients,
                "pending": pending_clients
            }
        })
    
    return {
        "total_commission_payable": round(total_commission_payable, 2),
        "agent_commissions": agent_commissions,
        "note": "Commission is calculated on Net Value (excl. GST) only for fully paid clients (balance = 0)"
    }

@api_router.get("/reports/commission-monthly")
async def get_monthly_commission(admin: dict = Depends(require_admin)):
    """Monthly and yearly commission totals"""
    users = await db.users.find({"role": "sales_agent", "commission_type": "percentage"}, {"_id": 0, "password": 0}).to_list(1000)
    clients = await db.clients.find({"status": "Closed"}, {"_id": 0}).to_list(1000)
    
    monthly_data = {}
    yearly_data = {}
    
    for user in users:
        if not user.get("commission_percentage"):
            continue
        
        agent_clients = [c for c in clients if c.get("sales_agent_id") == user["id"]]
        
        for c in agent_clients:
            try:
                created = datetime.fromisoformat(c["created_at"]) if isinstance(c["created_at"], str) else c["created_at"]
                month_key = created.strftime("%Y-%m")
                year_key = created.strftime("%Y")
                
                payments = await db.payments.find({"client_id": c["id"]}, {"_id": 0}).to_list(1000)
                client_received = sum(p.get("amount_received", 0) for p in payments)
                client_gst = c.get("gst_applicable_amount", 0) * GST_RATE
                client_net = client_received - client_gst
                commission = client_net * (user["commission_percentage"] / 100)
                
                if month_key not in monthly_data:
                    monthly_data[month_key] = {"month": month_key, "commission": 0}
                monthly_data[month_key]["commission"] += commission
                
                if year_key not in yearly_data:
                    yearly_data[year_key] = {"year": year_key, "commission": 0}
                yearly_data[year_key]["commission"] += commission
            except:
                pass
    
    return {
        "monthly": sorted([{"month": k, "commission": round(v["commission"], 2)} for k, v in monthly_data.items()], key=lambda x: x["month"]),
        "yearly": sorted([{"year": k, "commission": round(v["commission"], 2)} for k, v in yearly_data.items()], key=lambda x: x["year"])
    }

# ==================== REFERENCE DATA ENDPOINTS ====================

@api_router.get("/reference/statuses")
async def get_statuses():
    """Get valid status options"""
    return {"statuses": VALID_STATUSES}

@api_router.get("/reference/lost-reasons")
async def get_lost_reasons():
    """Get valid lost reasons"""
    return {"reasons": VALID_LOST_REASONS}

@api_router.get("/reference/payment-stages")
async def get_payment_stages():
    """Get valid payment stages"""
    return {"stages": PAYMENT_STAGES}

@api_router.get("/reference/quote-event-types")
async def get_quote_event_types():
    """Get list of event types for quote creation"""
    return {"event_types": QUOTE_EVENT_TYPES}

@api_router.get("/reference/quote-resources")
async def get_quote_resources():
    """Get list of resources that can be allocated per event in quotes"""
    return {"resources": QUOTE_RESOURCES}

@api_router.get("/reference/deliverables")
async def get_deliverables_list():
    """Get list of deliverables for CRM integration"""
    return {"deliverables": DELIVERABLES_LIST}

@api_router.get("/reference/services-offered")
async def get_services_offered_list():
    """Get master list of services that can be offered"""
    return {"services": SERVICES_OFFERED_LIST}

@api_router.get("/reference/event-types")
async def get_event_types():
    """Get list of event types"""
    return {"event_types": EVENT_TYPES}

@api_router.get("/reference/event-services")
async def get_event_services():
    """Get list of services that can be allocated to events"""
    return {"services": EVENT_SERVICES}

# ==================== PRODUCTION HANDOFF ENDPOINTS ====================

@api_router.get("/clients/{client_id}/production-handoff")
async def get_production_handoff(client_id: str, current_user: dict = Depends(get_current_user)):
    """Get complete production handoff data for a client"""
    client = await db.clients.find_one({"id": client_id}, {"_id": 0})
    if not client:
        raise HTTPException(status_code=404, detail="Client not found")
    
    # Check access
    if current_user["role"] == "sales_agent" and client.get("sales_agent_id") != current_user["id"]:
        raise HTTPException(status_code=403, detail="Access denied")
    
    # Only available for Closed clients
    if client["status"] != "Closed":
        return {
            "client_id": client_id,
            "status": client["status"],
            "message": "Production handoff is only available for Closed clients",
            "services_offered": None,
            "events": [],
            "allocations": [],
            "is_locked": False,
            "can_be_locked": False
        }
    
    # Get services offered
    services_doc = await db.services_offered.find_one({"client_id": client_id}, {"_id": 0})
    
    # Get events
    events = await db.client_events.find({"client_id": client_id}, {"_id": 0}).to_list(100)
    
    # Get allocations
    allocations = await db.event_allocations.find({"client_id": client_id}, {"_id": 0}).to_list(1000)
    
    # Check if can be locked (has services and at least one event with allocations)
    has_services = services_doc and len(services_doc.get("services", [])) > 0
    has_events = len(events) > 0
    has_allocations = len(allocations) > 0
    can_be_locked = has_services and has_events and has_allocations
    
    is_locked = services_doc.get("is_locked", False) if services_doc else False
    
    return {
        "client_id": client_id,
        "status": client["status"],
        "services_offered": services_doc,
        "events": events,
        "allocations": allocations,
        "is_locked": is_locked,
        "can_be_locked": can_be_locked
    }

@api_router.post("/clients/{client_id}/services-offered")
async def save_services_offered(client_id: str, data: ServicesOfferedCreate, current_user: dict = Depends(get_current_user)):
    """Save services offered for a client"""
    client = await db.clients.find_one({"id": client_id}, {"_id": 0})
    if not client:
        raise HTTPException(status_code=404, detail="Client not found")
    
    # Check access
    if current_user["role"] == "sales_agent" and client.get("sales_agent_id") != current_user["id"]:
        raise HTTPException(status_code=403, detail="Access denied")
    
    if client["status"] != "Closed":
        raise HTTPException(status_code=400, detail="Services can only be added for Closed clients")
    
    # Check if already locked
    existing = await db.services_offered.find_one({"client_id": client_id}, {"_id": 0})
    if existing and existing.get("is_locked"):
        raise HTTPException(status_code=400, detail="Services are locked and cannot be modified")
    
    # Validate services
    valid_service_ids = [s["id"] for s in SERVICES_OFFERED_LIST]
    for service in data.services:
        if service.service_id not in valid_service_ids:
            raise HTTPException(status_code=400, detail=f"Invalid service: {service.service_id}")
    
    now = datetime.now(timezone.utc).isoformat()
    
    # Prepare services data
    services_list = []
    for service in data.services:
        service_info = next((s for s in SERVICES_OFFERED_LIST if s["id"] == service.service_id), None)
        services_list.append({
            "service_id": service.service_id,
            "service_name": service_info["name"] if service_info else service.service_id,
            "subfield_value": service.subfield_value
        })
    
    if existing:
        # Update existing
        await db.services_offered.update_one(
            {"client_id": client_id},
            {"$set": {
                "services": services_list,
                "updated_at": now
            }}
        )
    else:
        # Create new
        doc = {
            "id": str(uuid.uuid4()),
            "client_id": client_id,
            "services": services_list,
            "is_locked": False,
            "locked_at": None,
            "locked_by": None,
            "created_at": now,
            "updated_at": now
        }
        await db.services_offered.insert_one(doc)
    
    updated = await db.services_offered.find_one({"client_id": client_id}, {"_id": 0})
    return updated

@api_router.post("/clients/{client_id}/events")
async def create_client_event(client_id: str, data: EventCreate, current_user: dict = Depends(get_current_user)):
    """Create a new event for a client"""
    client = await db.clients.find_one({"id": client_id}, {"_id": 0})
    if not client:
        raise HTTPException(status_code=404, detail="Client not found")
    
    # Check access
    if current_user["role"] == "sales_agent" and client.get("sales_agent_id") != current_user["id"]:
        raise HTTPException(status_code=403, detail="Access denied")
    
    if client["status"] != "Closed":
        raise HTTPException(status_code=400, detail="Events can only be added for Closed clients")
    
    # Check if locked
    services_doc = await db.services_offered.find_one({"client_id": client_id}, {"_id": 0})
    if services_doc and services_doc.get("is_locked"):
        raise HTTPException(status_code=400, detail="Production handoff is locked. Cannot add events.")
    
    # Validate event type
    if data.event_type not in EVENT_TYPES:
        raise HTTPException(status_code=400, detail=f"Invalid event type: {data.event_type}")
    
    now = datetime.now(timezone.utc).isoformat()
    event_id = str(uuid.uuid4())
    
    event_doc = {
        "id": event_id,
        "client_id": client_id,
        "event_date": data.event_date,
        "event_type": data.event_type,
        "special_requirements": data.special_requirements,
        "created_at": now
    }
    
    await db.client_events.insert_one(event_doc)
    
    return {**event_doc, "_id": None}

@api_router.get("/clients/{client_id}/events")
async def get_client_events(client_id: str, current_user: dict = Depends(get_current_user)):
    """Get all events for a client"""
    client = await db.clients.find_one({"id": client_id}, {"_id": 0})
    if not client:
        raise HTTPException(status_code=404, detail="Client not found")
    
    # Check access
    if current_user["role"] == "sales_agent" and client.get("sales_agent_id") != current_user["id"]:
        raise HTTPException(status_code=403, detail="Access denied")
    
    events = await db.client_events.find({"client_id": client_id}, {"_id": 0}).to_list(100)
    return events

@api_router.delete("/clients/{client_id}/events/{event_id}")
async def delete_client_event(client_id: str, event_id: str, current_user: dict = Depends(get_current_user)):
    """Delete an event and its allocations"""
    client = await db.clients.find_one({"id": client_id}, {"_id": 0})
    if not client:
        raise HTTPException(status_code=404, detail="Client not found")
    
    # Check access
    if current_user["role"] == "sales_agent" and client.get("sales_agent_id") != current_user["id"]:
        raise HTTPException(status_code=403, detail="Access denied")
    
    # Check if locked
    services_doc = await db.services_offered.find_one({"client_id": client_id}, {"_id": 0})
    if services_doc and services_doc.get("is_locked"):
        raise HTTPException(status_code=400, detail="Production handoff is locked. Cannot delete events.")
    
    # Delete allocations for this event
    await db.event_allocations.delete_many({"event_id": event_id})
    
    # Delete the event
    result = await db.client_events.delete_one({"id": event_id, "client_id": client_id})
    
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Event not found")
    
    return {"message": "Event deleted successfully"}

@api_router.post("/clients/{client_id}/event-allocations")
async def save_event_allocations(client_id: str, allocations: List[EventAllocationCreate], current_user: dict = Depends(get_current_user)):
    """Save event-wise service allocations (replaces all existing allocations for the client)"""
    client = await db.clients.find_one({"id": client_id}, {"_id": 0})
    if not client:
        raise HTTPException(status_code=404, detail="Client not found")
    
    # Check access
    if current_user["role"] == "sales_agent" and client.get("sales_agent_id") != current_user["id"]:
        raise HTTPException(status_code=403, detail="Access denied")
    
    if client["status"] != "Closed":
        raise HTTPException(status_code=400, detail="Allocations can only be added for Closed clients")
    
    # Check if locked
    services_doc = await db.services_offered.find_one({"client_id": client_id}, {"_id": 0})
    if services_doc and services_doc.get("is_locked"):
        raise HTTPException(status_code=400, detail="Production handoff is locked. Cannot modify allocations.")
    
    # Validate that allocated services are in services offered
    offered_service_ids = [s["service_id"] for s in (services_doc.get("services", []) if services_doc else [])]
    valid_event_service_ids = [s["id"] for s in EVENT_SERVICES]
    
    for alloc in allocations:
        if alloc.service_id not in valid_event_service_ids:
            raise HTTPException(status_code=400, detail=f"Invalid service for allocation: {alloc.service_id}")
        
        # Check if service is in offered services (mapping to equivalent)
        service_offered = alloc.service_id in offered_service_ids
        if not service_offered:
            raise HTTPException(
                status_code=400, 
                detail=f"Cannot allocate '{alloc.service_id}' - not in Services Offered. Add it to Services Offered first."
            )
    
    now = datetime.now(timezone.utc).isoformat()
    
    # Delete existing allocations and insert new ones
    await db.event_allocations.delete_many({"client_id": client_id})
    
    if allocations:
        docs = []
        for alloc in allocations:
            docs.append({
                "id": str(uuid.uuid4()),
                "client_id": client_id,
                "event_id": alloc.event_id,
                "service_id": alloc.service_id,
                "quantity": alloc.quantity,
                "created_at": now
            })
        await db.event_allocations.insert_many(docs)
    
    # Return updated allocations
    updated = await db.event_allocations.find({"client_id": client_id}, {"_id": 0}).to_list(1000)
    return updated

@api_router.post("/clients/{client_id}/production-handoff/lock")
async def lock_production_handoff(client_id: str, current_user: dict = Depends(get_current_user)):
    """Lock the production handoff (after advance payment)"""
    client = await db.clients.find_one({"id": client_id}, {"_id": 0})
    if not client:
        raise HTTPException(status_code=404, detail="Client not found")
    
    # Check access
    if current_user["role"] == "sales_agent" and client.get("sales_agent_id") != current_user["id"]:
        raise HTTPException(status_code=403, detail="Access denied")
    
    if client["status"] != "Closed":
        raise HTTPException(status_code=400, detail="Can only lock for Closed clients")
    
    # Check if has services, events, and allocations
    services_doc = await db.services_offered.find_one({"client_id": client_id}, {"_id": 0})
    if not services_doc or len(services_doc.get("services", [])) == 0:
        raise HTTPException(status_code=400, detail="Cannot lock: No services offered defined")
    
    events = await db.client_events.find({"client_id": client_id}, {"_id": 0}).to_list(100)
    if len(events) == 0:
        raise HTTPException(status_code=400, detail="Cannot lock: No events defined")
    
    allocations = await db.event_allocations.find({"client_id": client_id}, {"_id": 0}).to_list(1000)
    if len(allocations) == 0:
        raise HTTPException(status_code=400, detail="Cannot lock: No service allocations defined")
    
    now = datetime.now(timezone.utc).isoformat()
    
    await db.services_offered.update_one(
        {"client_id": client_id},
        {"$set": {
            "is_locked": True,
            "locked_at": now,
            "locked_by": current_user["id"]
        }}
    )
    
    return {"message": "Production handoff locked successfully", "locked_at": now}

@api_router.post("/clients/{client_id}/production-handoff/unlock")
async def unlock_production_handoff(client_id: str, current_user: dict = Depends(require_admin)):
    """Unlock the production handoff (Admin only)"""
    client = await db.clients.find_one({"id": client_id}, {"_id": 0})
    if not client:
        raise HTTPException(status_code=404, detail="Client not found")
    
    services_doc = await db.services_offered.find_one({"client_id": client_id}, {"_id": 0})
    if not services_doc:
        raise HTTPException(status_code=404, detail="No production handoff data found")
    
    now = datetime.now(timezone.utc).isoformat()
    
    # Log the unlock action
    await db.audit_logs.insert_one({
        "id": str(uuid.uuid4()),
        "action": "production_handoff_unlock",
        "client_id": client_id,
        "admin_id": current_user["id"],
        "admin_name": current_user["name"],
        "timestamp": now
    })
    
    await db.services_offered.update_one(
        {"client_id": client_id},
        {"$set": {
            "is_locked": False,
            "locked_at": None,
            "locked_by": None,
            "updated_at": now
        }}
    )
    
    return {"message": "Production handoff unlocked successfully", "unlocked_at": now}

# ==================== CRM INTEGRATION ====================

@api_router.post("/clients/import")
async def import_client_crm(data: CRMImport, current_user: dict = Depends(require_sales_agent)):
    client_id = str(uuid.uuid4())
    now = datetime.now(timezone.utc).isoformat()
    
    gst_applicable = data.total_project_value * 0.5
    
    client_doc = {
        "id": client_id,
        "customer_name": data.customer_name,
        "email": data.email,
        "phone": data.phone,
        "event_date": data.event_date,
        "location": data.location,
        "events": data.events,
        "quoted_amount": data.total_project_value,
        "gst_applicable_amount": gst_applicable,
        "gst_amount": gst_applicable * GST_RATE,
        "final_costing_with_gst": gst_applicable * (1 + GST_RATE),
        "total_project_value": data.total_project_value,
        "total_addons": 0,
        "total_payments": 0,
        "balance_amount": data.total_project_value + (gst_applicable * GST_RATE),
        "net_receivable": data.total_project_value,
        "sales_agent_id": current_user["id"],
        "sales_agent_name": current_user["name"],
        "lead_source": "CRM Import",
        "status": "Potential",
        "lost_reason": None,
        "production_approval": None,
        "quote_locked": False,
        "created_at": now,
        "updated_at": now
    }
    await db.clients.insert_one(client_doc)
    
    return {"message": "Client imported successfully", "client_id": client_id}

# ==================== SEED DATA ====================

@api_router.post("/seed")
async def seed_data():
    admin = await db.users.find_one({"username": "admin"})
    if not admin:
        admin_id = str(uuid.uuid4())
        now = datetime.now(timezone.utc).isoformat()
        await db.users.insert_one({
            "id": admin_id,
            "username": "admin",
            "email": "admin@lightbucket.com",
            "name": "Admin",
            "role": "admin",
            "password": hash_password("admin123"),
            "commission_type": None,
            "commission_percentage": None,
            "created_at": now
        })
        return {"message": "Admin user created", "username": "admin", "password": "admin123"}
    return {"message": "Admin already exists", "username": "admin"}

# ==================== HEALTH CHECK ====================

@api_router.get("/")
async def root():
    return {"message": "Lightbucket Productions API", "version": "2.0.0"}

@api_router.get("/health")
async def health():
    return {"status": "healthy"}

# ==================== DELIVERABLES ENDPOINTS ====================

class DeliverableUpdate(BaseModel):
    deliverable_id: str
    completed: bool
    completed_date: Optional[str] = None
    notes: Optional[str] = None

@api_router.put("/clients/{client_id}/deliverables")
async def update_client_deliverables(client_id: str, deliverables: List[DeliverableUpdate], current_user: dict = Depends(require_sales_agent)):
    """Update deliverables for a closed client (for CRM integration)"""
    client = await db.clients.find_one({"id": client_id}, {"_id": 0})
    if not client:
        raise HTTPException(status_code=404, detail="Client not found")
    
    if client["sales_agent_id"] != current_user["id"]:
        raise HTTPException(status_code=403, detail="Access denied")
    
    if client["status"] != "Closed":
        raise HTTPException(status_code=400, detail="Deliverables can only be updated for Closed clients")
    
    # Build deliverables list with details from reference
    updated_deliverables = []
    for d in deliverables:
        # Find the deliverable info from reference
        deliverable_info = next((item for item in DELIVERABLES_LIST if item["id"] == d.deliverable_id), None)
        if deliverable_info:
            updated_deliverables.append({
                "id": d.deliverable_id,
                "name": deliverable_info["name"],
                "description": deliverable_info["description"],
                "completed": d.completed,
                "completed_date": d.completed_date,
                "notes": d.notes
            })
    
    await db.clients.update_one(
        {"id": client_id}, 
        {"$set": {"deliverables": updated_deliverables, "updated_at": datetime.now(timezone.utc).isoformat()}}
    )
    
    updated_client = await db.clients.find_one({"id": client_id}, {"_id": 0})
    return build_client_response(updated_client)

@api_router.get("/clients/{client_id}/deliverables")
async def get_client_deliverables(client_id: str, current_user: dict = Depends(get_current_user)):
    """Get deliverables for a client"""
    client = await db.clients.find_one({"id": client_id}, {"_id": 0})
    if not client:
        raise HTTPException(status_code=404, detail="Client not found")
    
    if current_user["role"] == "sales_agent" and client["sales_agent_id"] != current_user["id"]:
        raise HTTPException(status_code=403, detail="Access denied")
    
    # If client is closed and has no deliverables set, initialize with default list
    if client["status"] == "Closed" and not client.get("deliverables"):
        default_deliverables = [
            {
                "id": d["id"],
                "name": d["name"],
                "description": d["description"],
                "completed": False,
                "completed_date": None,
                "notes": None
            }
            for d in DELIVERABLES_LIST
        ]
        return {"client_id": client_id, "status": client["status"], "deliverables": default_deliverables}
    
    return {
        "client_id": client_id,
        "status": client["status"],
        "deliverables": client.get("deliverables", [])
    }

# ==================== QUOTE PDF GENERATION ====================

@api_router.get("/clients/{client_id}/quote-pdf")
async def generate_quote_pdf(client_id: str, current_user: dict = Depends(get_current_user)):
    """Generate a quotation PDF for download"""
    from fastapi.responses import Response
    
    client = await db.clients.find_one({"id": client_id}, {"_id": 0})
    if not client:
        raise HTTPException(status_code=404, detail="Client not found")
    
    if current_user["role"] == "sales_agent" and client["sales_agent_id"] != current_user["id"]:
        raise HTTPException(status_code=403, detail="Access denied")
    
    # Get quote events
    quote_events = client.get("quote_events", [])
    
    # Generate HTML for the quote
    html_content = generate_quote_html(client, quote_events)
    
    return {
        "client_id": client_id,
        "client_name": client["customer_name"],
        "html_content": html_content,
        "quote_events": quote_events
    }

def generate_quote_html(client: dict, quote_events: list) -> str:
    """Generate professional HTML quotation matching Lightbucket format"""
    from datetime import datetime
    
    # Get current date for the quote
    quote_date = datetime.now().strftime("%d %B %Y")
    
    # Group events by date
    events_by_date = {}
    for event in quote_events:
        date = event.get("event_date", "TBD")
        if date not in events_by_date:
            events_by_date[date] = []
        events_by_date[date].append(event)
    
    # Format dates nicely
    def format_date(date_str):
        try:
            from datetime import datetime
            dt = datetime.strptime(date_str, "%Y-%m-%d")
            day = dt.day
            suffix = 'th' if 11 <= day <= 13 else {1: 'st', 2: 'nd', 3: 'rd'}.get(day % 10, 'th')
            return dt.strftime(f"{day}{suffix} %B")
        except:
            return date_str
    
    # Build resource allocation table
    resource_table_html = ""
    if quote_events:
        # Header row with dates
        date_headers = ""
        for date in sorted(events_by_date.keys()):
            events = events_by_date[date]
            formatted_date = format_date(date)
            date_headers += f'<th colspan="{len(events)}" style="background:#4a5568;color:white;padding:12px;text-align:center;border:1px solid #2d3748;">{formatted_date}</th>'
        
        # Venue row
        venue_cells = ""
        for date in sorted(events_by_date.keys()):
            events = events_by_date[date]
            venue_name = events[0].get("venue") or client.get("venue") or client.get("location", "")
            venue_cells += f'<td colspan="{len(events)}" style="background:#edf2f7;padding:10px;text-align:center;font-weight:bold;border:1px solid #e2e8f0;">{venue_name}</td>'
        
        # Event row
        event_cells = ""
        for date in sorted(events_by_date.keys()):
            for event in events_by_date[date]:
                event_cells += f'<td style="background:#c6f6d5;padding:10px;text-align:center;font-weight:600;border:1px solid #9ae6b4;">{event.get("event_type", "")}</td>'
        
        # Resource rows
        def build_resource_row(label, key, is_count=True):
            cells = ""
            for date in sorted(events_by_date.keys()):
                for event in events_by_date[date]:
                    value = event.get(key, 0 if is_count else False)
                    if is_count:
                        cell_content = f'✓ ({value})' if value > 0 else '-'
                    else:
                        cell_content = '✓' if value else '-'
                    cells += f'<td style="padding:10px;text-align:center;border:1px solid #e2e8f0;">{cell_content}</td>'
            return f'<tr><td style="padding:10px;font-weight:500;border:1px solid #e2e8f0;background:#f7fafc;">{label}</td>{cells}</tr>'
        
        # Total crew row
        total_cells = ""
        for date in sorted(events_by_date.keys()):
            for event in events_by_date[date]:
                total = (event.get("photographers", 0) or 0) + (event.get("videographers", 0) or 0)
                total_cells += f'<td style="padding:10px;text-align:center;font-weight:bold;border:1px solid #e2e8f0;background:#edf2f7;">{total}</td>'
        
        resource_table_html = f'''
        <table style="width:100%;border-collapse:collapse;margin:20px 0;">
            <thead>
                <tr>
                    <th style="background:#2d3748;color:white;padding:12px;text-align:left;border:1px solid #2d3748;width:200px;">LIGHTBUCKET PRODUCTIONS</th>
                    {date_headers}
                </tr>
            </thead>
            <tbody>
                <tr>
                    <td style="padding:10px;font-weight:600;border:1px solid #e2e8f0;background:#f7fafc;">Venue</td>
                    {venue_cells}
                </tr>
                <tr>
                    <td style="padding:10px;font-weight:600;border:1px solid #e2e8f0;background:#f7fafc;">Event</td>
                    {event_cells}
                </tr>
                {build_resource_row("Team of Photographers", "photographers", True)}
                {build_resource_row("Team of Videographers", "videographers", True)}
                {build_resource_row("Drone", "drone", False)}
                {build_resource_row("LED Walls", "led_walls", False)}
                {build_resource_row("Live Stream", "live_stream", False)}
                <tr>
                    <td style="padding:10px;font-weight:bold;border:1px solid #e2e8f0;background:#edf2f7;">Total Crew</td>
                    {total_cells}
                </tr>
            </tbody>
        </table>
        '''
    
    # Build deliverables section - matching the user's PDF format exactly
    selected_deliverables = client.get("selected_deliverables", [])
    deliverables_html = ""
    if selected_deliverables:
        deliverables_rows = ""
        idx = 1
        
        for d in selected_deliverables:
            deliverable_id = d.get('id', '')
            name = d.get('name', '')
            fields = d.get('fields', {})
            
            # Custom deliverables (free text)
            if deliverable_id.startswith('custom_'):
                deliverables_rows += f'''
                <tr style="{'background:#f7fafc;' if idx % 2 == 0 else ''}">
                    <td style="padding:12px;border:1px solid #e2e8f0;text-align:center;font-weight:bold;">{idx}</td>
                    <td style="padding:12px;border:1px solid #e2e8f0;font-weight:600;">Additional</td>
                    <td style="padding:12px;border:1px solid #e2e8f0;">{name}</td>
                </tr>
                '''
                idx += 1
                continue
            
            # Timeless Frames - single line with photo count
            if deliverable_id == 'timeless_frames':
                photo_count = fields.get('photo_count', '600-800')
                details = f"{photo_count} edited pictures, color-graded to perfection from the wedding festivities - including portraits, thematic shoots, capturing the essence of celebration."
                deliverables_rows += f'''
                <tr style="{'background:#f7fafc;' if idx % 2 == 0 else ''}">
                    <td style="padding:12px;border:1px solid #e2e8f0;text-align:center;font-weight:bold;">{idx}</td>
                    <td style="padding:12px;border:1px solid #e2e8f0;font-weight:600;">Timeless Frames</td>
                    <td style="padding:12px;border:1px solid #e2e8f0;">{details}</td>
                </tr>
                '''
                idx += 1
            
            # Cinematic Wedding Film - duration on one line, reels as separate main item
            elif deliverable_id == 'cinematic_wedding_film':
                duration = fields.get('duration', '4-6 minutes')
                reels = fields.get('reels', '1')
                
                # Film entry
                film_details = f"{duration} cinematic film from the wedding, tailored to your love story, encompassing the whole event."
                deliverables_rows += f'''
                <tr style="{'background:#f7fafc;' if idx % 2 == 0 else ''}">
                    <td style="padding:12px;border:1px solid #e2e8f0;text-align:center;font-weight:bold;">{idx}</td>
                    <td style="padding:12px;border:1px solid #e2e8f0;font-weight:600;">Cinematic Wedding Film</td>
                    <td style="padding:12px;border:1px solid #e2e8f0;">{film_details}</td>
                </tr>
                '''
                idx += 1
                
                # Reels as separate main numbered item
                if reels and int(reels) > 0:
                    reel_text = "reel" if int(reels) == 1 else "reels"
                    reel_details = f"{reels} beautifully crafted {reel_text} [the theme & concept will be decided during the creative process]"
                    deliverables_rows += f'''
                    <tr style="{'background:#f7fafc;' if idx % 2 == 0 else ''}">
                        <td style="padding:12px;border:1px solid #e2e8f0;text-align:center;font-weight:bold;">{idx}</td>
                        <td style="padding:12px;border:1px solid #e2e8f0;font-weight:600;">Reels</td>
                        <td style="padding:12px;border:1px solid #e2e8f0;">{reel_details}</td>
                    </tr>
                    '''
                    idx += 1
            
            # Full Feature Film
            elif deliverable_id == 'full_feature_film':
                duration = fields.get('duration', '60+ minutes')
                details = f"A cinematic retelling of your celebration, running {duration}—crafted to capture every nuance, moment, and emotion."
                deliverables_rows += f'''
                <tr style="{'background:#f7fafc;' if idx % 2 == 0 else ''}">
                    <td style="padding:12px;border:1px solid #e2e8f0;text-align:center;font-weight:bold;">{idx}</td>
                    <td style="padding:12px;border:1px solid #e2e8f0;font-weight:600;">The Full Feature Film</td>
                    <td style="padding:12px;border:1px solid #e2e8f0;">{details}</td>
                </tr>
                '''
                idx += 1
            
            # Albums - album count first, then details
            elif deliverable_id == 'albums':
                quantity = fields.get('quantity', '1')
                photo_count = fields.get('photo_count', '175')
                leaflets = fields.get('leaflets', '30-35')
                details = f"{quantity} Signature Lightbucket Productions album with {photo_count} pictures [{leaflets} leaflets]"
                deliverables_rows += f'''
                <tr style="{'background:#f7fafc;' if idx % 2 == 0 else ''}">
                    <td style="padding:12px;border:1px solid #e2e8f0;text-align:center;font-weight:bold;">{idx}</td>
                    <td style="padding:12px;border:1px solid #e2e8f0;font-weight:600;">Albums</td>
                    <td style="padding:12px;border:1px solid #e2e8f0;">{details}</td>
                </tr>
                '''
                idx += 1
            
            # Personalized Consultation
            elif deliverable_id == 'personalized_consultation':
                details = "Creative sessions with our Creative Director to plan your shoot."
                deliverables_rows += f'''
                <tr style="{'background:#f7fafc;' if idx % 2 == 0 else ''}">
                    <td style="padding:12px;border:1px solid #e2e8f0;text-align:center;font-weight:bold;">{idx}</td>
                    <td style="padding:12px;border:1px solid #e2e8f0;font-weight:600;">Personalized Consultation</td>
                    <td style="padding:12px;border:1px solid #e2e8f0;">{details}</td>
                </tr>
                '''
                idx += 1
            
            # Secure Cloud Access
            elif deliverable_id == 'secure_cloud_access':
                details = "Exclusive and secure link to view all candid photographs and videos conveniently from anywhere."
                deliverables_rows += f'''
                <tr style="{'background:#f7fafc;' if idx % 2 == 0 else ''}">
                    <td style="padding:12px;border:1px solid #e2e8f0;text-align:center;font-weight:bold;">{idx}</td>
                    <td style="padding:12px;border:1px solid #e2e8f0;font-weight:600;">Secure Cloud Access</td>
                    <td style="padding:12px;border:1px solid #e2e8f0;">{details}</td>
                </tr>
                '''
                idx += 1
            
            # LED Wall - one liner
            elif deliverable_id == 'led_wall':
                size = fields.get('size', '')
                events = fields.get('events', 'reception')
                size_text = f" (size: {size})" if size else ""
                details = f"LED Wall{size_text} placed at the {events} event."
                deliverables_rows += f'''
                <tr style="{'background:#f7fafc;' if idx % 2 == 0 else ''}">
                    <td style="padding:12px;border:1px solid #e2e8f0;text-align:center;font-weight:bold;">{idx}</td>
                    <td style="padding:12px;border:1px solid #e2e8f0;font-weight:600;">LED Wall</td>
                    <td style="padding:12px;border:1px solid #e2e8f0;">{details}</td>
                </tr>
                '''
                idx += 1
            
            # Drone Coverage - one liner
            elif deliverable_id == 'drone_coverage':
                events = fields.get('events', 'wedding')
                details = f"Aerial drone shots covering the {events} events."
                deliverables_rows += f'''
                <tr style="{'background:#f7fafc;' if idx % 2 == 0 else ''}">
                    <td style="padding:12px;border:1px solid #e2e8f0;text-align:center;font-weight:bold;">{idx}</td>
                    <td style="padding:12px;border:1px solid #e2e8f0;font-weight:600;">Drone Coverage</td>
                    <td style="padding:12px;border:1px solid #e2e8f0;">{details}</td>
                </tr>
                '''
                idx += 1
            
            # Live Streaming - one liner
            elif deliverable_id == 'live_streaming':
                platform = fields.get('platform', 'YouTube')
                events = fields.get('events', 'wedding')
                details = f"Live streaming on {platform} for the {events} event."
                deliverables_rows += f'''
                <tr style="{'background:#f7fafc;' if idx % 2 == 0 else ''}">
                    <td style="padding:12px;border:1px solid #e2e8f0;text-align:center;font-weight:bold;">{idx}</td>
                    <td style="padding:12px;border:1px solid #e2e8f0;font-weight:600;">Live Streaming</td>
                    <td style="padding:12px;border:1px solid #e2e8f0;">{details}</td>
                </tr>
                '''
                idx += 1
            
            # Generic fallback
            else:
                description = d.get('description', name)
                deliverables_rows += f'''
                <tr style="{'background:#f7fafc;' if idx % 2 == 0 else ''}">
                    <td style="padding:12px;border:1px solid #e2e8f0;text-align:center;font-weight:bold;">{idx}</td>
                    <td style="padding:12px;border:1px solid #e2e8f0;font-weight:600;">{name}</td>
                    <td style="padding:12px;border:1px solid #e2e8f0;">{description}</td>
                </tr>
                '''
                idx += 1
        
        deliverables_html = f'''
        <h2 style="color:#2d3748;margin-top:40px;margin-bottom:20px;font-size:1.5rem;">Deliverables :</h2>
        <table style="width:100%;border-collapse:collapse;">
            <thead>
                <tr>
                    <th style="background:#4a5568;color:white;padding:12px;text-align:center;border:1px solid #2d3748;width:50px;">#</th>
                    <th style="background:#4a5568;color:white;padding:12px;text-align:left;border:1px solid #2d3748;width:200px;">Deliverable</th>
                    <th style="background:#4a5568;color:white;padding:12px;text-align:left;border:1px solid #2d3748;">Details</th>
                </tr>
            </thead>
            <tbody>
                {deliverables_rows}
            </tbody>
        </table>
        '''
    
    # Format the quoted amount
    quoted_amount = client.get("quoted_amount", 0)
    formatted_amount = f"₹ {quoted_amount:,.0f}".replace(",", ",")
    
    # Build the complete HTML - Clean professional format
    html = f'''
    <!DOCTYPE html>
    <html>
    <head>
        <meta charset="UTF-8">
        <style>
            @import url('https://fonts.googleapis.com/css2?family=Playfair+Display:wght@400;600;700&family=Inter:wght@400;500;600;700&display=swap');
            
            * {{
                margin: 0;
                padding: 0;
                box-sizing: border-box;
            }}
            
            body {{
                font-family: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
                color: #2d3748;
                line-height: 1.6;
                background: white;
            }}
            
            .page {{
                max-width: 900px;
                margin: 0 auto;
                padding: 40px;
            }}
            
            .header {{
                text-align: center;
                margin-bottom: 40px;
                padding-bottom: 20px;
                border-bottom: 2px solid #7C9082;
            }}
            
            .logo {{
                font-family: 'Playfair Display', serif;
                font-size: 2rem;
                font-weight: 700;
                color: #2d3748;
                margin-bottom: 5px;
            }}
            
            .tagline {{
                font-style: italic;
                color: #718096;
                margin-bottom: 10px;
            }}
            
            .website {{
                color: #7C9082;
                font-size: 0.9rem;
            }}
            
            .quote-title {{
                font-family: 'Playfair Display', serif;
                font-size: 2.5rem;
                text-align: center;
                color: #2d3748;
                margin: 30px 0;
            }}
            
            .client-info {{
                background: #f7fafc;
                padding: 20px;
                border-radius: 8px;
                margin-bottom: 30px;
            }}
            
            .client-info p {{
                margin: 8px 0;
            }}
            
            .client-info strong {{
                color: #4a5568;
                min-width: 150px;
                display: inline-block;
            }}
            
            .costing {{
                background: linear-gradient(135deg, #7C9082 0%, #5a6b5f 100%);
                color: white;
                padding: 30px;
                border-radius: 8px;
                text-align: center;
                margin-top: 40px;
            }}
            
            .costing-title {{
                font-size: 1.1rem;
                margin-bottom: 15px;
                opacity: 0.9;
            }}
            
            .costing-amount {{
                font-family: 'Playfair Display', serif;
                font-size: 2.5rem;
                font-weight: 700;
            }}
            
            .costing-note {{
                font-size: 0.9rem;
                margin-top: 10px;
                opacity: 0.8;
            }}
            
            .footer {{
                text-align: center;
                margin-top: 40px;
                padding-top: 20px;
                border-top: 1px solid #e2e8f0;
                color: #718096;
                font-size: 0.9rem;
            }}
            
            @media print {{
                body {{
                    -webkit-print-color-adjust: exact;
                    print-color-adjust: exact;
                }}
                .page {{
                    padding: 20px;
                }}
            }}
        </style>
    </head>
    <body>
        <div class="page">
            <!-- Header -->
            <div class="header">
                <div class="logo">LIGHTBUCKET PRODUCTIONS</div>
                <div class="tagline">"Crafting memories, one love at a time."</div>
                <div class="website">www.lightbucketproductions.com</div>
            </div>
            
            <!-- Quote Title -->
            <h1 class="quote-title">QUOTATION</h1>
            
            <!-- Client Information -->
            <div class="client-info">
                <p><strong>Client:</strong> {client.get("customer_name", "")}</p>
                <p><strong>Event Date:</strong> {format_date(client.get("event_date", ""))}</p>
                <p><strong>Location:</strong> {client.get("location", "")}</p>
                <p><strong>Venue:</strong> {client.get("venue", "") or client.get("location", "")}</p>
                <p><strong>Quote Date:</strong> {quote_date}</p>
            </div>
            
            <!-- Resource Allocation Table -->
            {resource_table_html}
            
            <!-- Deliverables Section -->
            {deliverables_html}
            
            <!-- Costing Section -->
            <div class="costing">
                <div class="costing-title">Our comprehensive wedding package, including all premium services and deliverables, is priced at</div>
                <div class="costing-amount">{formatted_amount}</div>
                <div class="costing-note">(excluding GST)</div>
                <div class="costing-note" style="margin-top:15px;">*Customization options are available upon request</div>
            </div>
            
            <!-- Footer -->
            <div class="footer">
                <p>www.lightbucketproductions.com | {quote_date}</p>
            </div>
        </div>
    </body>
    </html>
    '''
    return html

# ==================== CRM DASHBOARD ====================

@api_router.post("/crm/sync-all")
async def sync_all_pending_to_crm(current_user: dict = Depends(require_admin)):
    """Sync ALL pending closed clients to external CRM - Admin only"""
    # Find all closed clients that haven't been synced
    pending_clients = await db.clients.find(
        {"status": "Closed", "$or": [{"crm_synced": False}, {"crm_synced": {"$exists": False}}]},
        {"_id": 0}
    ).to_list(None)
    
    results = {"success": 0, "failed": 0, "errors": []}
    
    for client in pending_clients:
        crm_result = await sync_client_to_external_crm(client)
        if crm_result.get("success"):
            await db.clients.update_one(
                {"id": client["id"]}, 
                {"$set": {"crm_synced": True, "crm_synced_at": datetime.now(timezone.utc), "crm_sync_error": None}}
            )
            results["success"] += 1
        else:
            await db.clients.update_one(
                {"id": client["id"]}, 
                {"$set": {"crm_synced": False, "crm_sync_error": crm_result.get('error')}}
            )
            results["failed"] += 1
            results["errors"].append({"client": client["customer_name"], "error": crm_result.get('error')})
    
    return {
        "message": f"Synced {results['success']} clients, {results['failed']} failed",
        "details": results
    }

@api_router.post("/crm/sync/{client_id}")
async def manual_crm_sync(client_id: str, current_user: dict = Depends(get_current_user)):
    """Manually trigger CRM sync for a closed client"""
    client = await db.clients.find_one({"id": client_id}, {"_id": 0})
    if not client:
        raise HTTPException(status_code=404, detail="Client not found")
    
    if current_user["role"] == "sales_agent" and client["sales_agent_id"] != current_user["id"]:
        raise HTTPException(status_code=403, detail="Access denied")
    
    if client["status"] != "Closed":
        raise HTTPException(status_code=400, detail="Only closed clients can be synced to CRM")
    
    crm_result = await sync_client_to_external_crm(client)
    
    if crm_result.get("success"):
        await db.clients.update_one(
            {"id": client_id}, 
            {"$set": {"crm_synced": True, "crm_synced_at": datetime.now(timezone.utc), "crm_sync_error": None}}
        )
        return {"success": True, "message": "Client synced to CRM successfully"}
    else:
        await db.clients.update_one(
            {"id": client_id}, 
            {"$set": {"crm_synced": False, "crm_sync_error": crm_result.get('error')}}
        )
        raise HTTPException(status_code=500, detail=f"CRM sync failed: {crm_result.get('error')}")

@api_router.get("/crm/closed-clients")
async def get_crm_closed_clients(current_user: dict = Depends(get_current_user)):
    """Get all closed clients for CRM dashboard - shows ALL clients for admin, own clients for sales agents"""
    # Only return clients with status "Closed"
    query = {"status": "Closed"}
    
    # If sales agent, only show their clients
    if current_user["role"] == "sales_agent":
        query["sales_agent_id"] = current_user["id"]
    
    clients = await db.clients.find(
        query,
        {
            "_id": 0,
            "id": 1,
            "customer_name": 1,
            "email": 1,
            "phone": 1,
            "event_date": 1,
            "events": 1,
            "location": 1,
            "venue": 1,
            "selected_deliverables": 1,
            "quote_events": 1,
            "created_at": 1,
            "updated_at": 1,
            "crm_synced": 1,
            "crm_synced_at": 1,
            "crm_sync_error": 1
        }
    ).sort("event_date", 1).to_list(None)
    
    return clients

# ==================== PRODUCTION HANDOFF PDF ====================

class ProductionNotesUpdate(BaseModel):
    production_notes: str

@api_router.put("/clients/{client_id}/production-notes")
async def update_production_notes(client_id: str, data: ProductionNotesUpdate, current_user: dict = Depends(get_current_user)):
    """Update production notes for a client - Required before PDF download"""
    client = await db.clients.find_one({"id": client_id}, {"_id": 0})
    if not client:
        raise HTTPException(status_code=404, detail="Client not found")
    
    if current_user["role"] == "sales_agent" and client["sales_agent_id"] != current_user["id"]:
        raise HTTPException(status_code=403, detail="Access denied")
    
    if client["status"] != "Closed":
        raise HTTPException(status_code=400, detail="Production notes can only be added for Closed clients")
    
    await db.clients.update_one(
        {"id": client_id},
        {"$set": {"production_notes": data.production_notes, "updated_at": datetime.now(timezone.utc)}}
    )
    
    return {"success": True, "message": "Production notes saved"}

@api_router.get("/clients/{client_id}/production-pdf")
async def generate_production_pdf(client_id: str, current_user: dict = Depends(get_current_user)):
    """Generate a Production Handoff PDF for download - Closed clients only, requires production notes"""
    client = await db.clients.find_one({"id": client_id}, {"_id": 0})
    if not client:
        raise HTTPException(status_code=404, detail="Client not found")
    
    if current_user["role"] == "sales_agent" and client["sales_agent_id"] != current_user["id"]:
        raise HTTPException(status_code=403, detail="Access denied")
    
    if client["status"] != "Closed":
        raise HTTPException(status_code=400, detail="Production PDF is only available for Closed clients")
    
    # Check for production notes - MANDATORY
    production_notes = client.get("production_notes", "")
    if not production_notes or not production_notes.strip():
        raise HTTPException(status_code=400, detail="Production notes are required before downloading the Production Sheet. Please add notes for the production team.")
    
    # Get quote events and deliverables
    quote_events = client.get("quote_events", [])
    selected_deliverables = client.get("selected_deliverables", [])
    
    # Generate HTML for production handoff
    html_content = generate_production_html(client, quote_events, selected_deliverables)
    
    return {
        "client_id": client_id,
        "client_name": client["customer_name"],
        "html_content": html_content
    }

def generate_production_html(client: dict, quote_events: list, deliverables: list) -> str:
    """Generate professional HTML production handoff sheet"""
    from datetime import datetime
    
    # Get current date
    generated_date = datetime.now().strftime("%d %B %Y")
    
    # Group events by date
    events_by_date = {}
    for event in quote_events:
        date = event.get("event_date", "TBD")
        if date not in events_by_date:
            events_by_date[date] = []
        events_by_date[date].append(event)
    
    # Format dates nicely
    def format_date(date_str):
        try:
            dt = datetime.strptime(date_str, "%Y-%m-%d")
            day = dt.day
            suffix = 'th' if 11 <= day <= 13 else {1: 'st', 2: 'nd', 3: 'rd'}.get(day % 10, 'th')
            return dt.strftime(f"{day}{suffix} %B %Y")
        except:
            return date_str
    
    # Build resource allocation table
    resource_table_html = ""
    if quote_events:
        # Header row with dates
        date_headers = ""
        for date in sorted(events_by_date.keys()):
            events = events_by_date[date]
            formatted_date = format_date(date)
            date_headers += f'<th colspan="{len(events)}" style="background:#2d3748;color:white;padding:12px;text-align:center;border:1px solid #1a202c;">{formatted_date}</th>'
        
        # Venue row
        venue_cells = ""
        for date in sorted(events_by_date.keys()):
            events = events_by_date[date]
            venue_name = events[0].get("venue") or client.get("venue") or client.get("location", "")
            venue_cells += f'<td colspan="{len(events)}" style="background:#edf2f7;padding:10px;text-align:center;font-weight:bold;border:1px solid #e2e8f0;">{venue_name}</td>'
        
        # Event row
        event_cells = ""
        for date in sorted(events_by_date.keys()):
            for event in events_by_date[date]:
                event_cells += f'<td style="background:#c6f6d5;padding:10px;text-align:center;font-weight:600;border:1px solid #9ae6b4;color:#276749;">{event.get("event_type", "")}</td>'
        
        # Resource rows
        def build_resource_row(label, key, is_count=True):
            cells = ""
            for date in sorted(events_by_date.keys()):
                for event in events_by_date[date]:
                    value = event.get(key, 0 if is_count else False)
                    if is_count:
                        cell_content = f'<span style="color:#38a169;">✓</span> <strong>{value}</strong>' if value > 0 else '<span style="color:#a0aec0;">-</span>'
                    else:
                        cell_content = '<span style="color:#38a169;font-size:1.2em;">✓</span>' if value else '<span style="color:#a0aec0;">-</span>'
                    cells += f'<td style="padding:10px;text-align:center;border:1px solid #e2e8f0;">{cell_content}</td>'
            return f'<tr><td style="padding:10px;font-weight:500;border:1px solid #e2e8f0;background:#f7fafc;">{label}</td>{cells}</tr>'
        
        # Total crew row
        total_cells = ""
        for date in sorted(events_by_date.keys()):
            for event in events_by_date[date]:
                total = (event.get("photographers", 0) or 0) + (event.get("videographers", 0) or 0)
                total_cells += f'<td style="padding:10px;text-align:center;font-weight:bold;border:1px solid #e2e8f0;background:#edf2f7;color:#2d3748;font-size:1.1em;">{total}</td>'
        
        resource_table_html = f'''
        <div style="margin:25px 0;">
            <h2 style="font-size:1.2rem;color:#2d3748;margin-bottom:15px;display:flex;align-items:center;">
                <span style="margin-right:8px;">📅</span> Events & Resource Allocation
            </h2>
            <table style="width:100%;border-collapse:collapse;">
                <thead>
                    <tr>
                        <th style="background:#1a202c;color:white;padding:12px;text-align:left;border:1px solid #1a202c;width:200px;">LIGHTBUCKET PRODUCTIONS</th>
                        {date_headers}
                    </tr>
                </thead>
                <tbody>
                    <tr><td style="padding:10px;font-weight:600;border:1px solid #e2e8f0;background:#f7fafc;">Venue</td>{venue_cells}</tr>
                    <tr><td style="padding:10px;font-weight:600;border:1px solid #e2e8f0;background:#f7fafc;">Event</td>{event_cells}</tr>
                    {build_resource_row("📷 Photographers", "photographers", True)}
                    {build_resource_row("🎥 Videographers", "videographers", True)}
                    {build_resource_row("🚁 Drone", "drone", False)}
                    {build_resource_row("📺 LED Walls", "led_walls", False)}
                    {build_resource_row("📡 Live Stream", "live_stream", False)}
                    <tr><td style="padding:10px;font-weight:700;border:1px solid #e2e8f0;background:#edf2f7;">👥 Total Crew</td>{total_cells}</tr>
                </tbody>
            </table>
        </div>
        '''
    else:
        resource_table_html = '''
        <div style="margin:25px 0;padding:20px;background:#f7fafc;border-radius:8px;text-align:center;color:#718096;">
            <p>No events defined for this project.</p>
        </div>
        '''
    
    # Build deliverables list
    deliverables_html = ""
    if deliverables:
        deliverables_items = ""
        for idx, d in enumerate(deliverables, 1):
            is_custom = d.get("id", "").startswith("custom_")
            badge = '<span style="background:#fef3c7;color:#92400e;padding:2px 8px;border-radius:4px;font-size:0.75rem;margin-left:8px;">Custom</span>' if is_custom else ''
            
            # Build fields display
            fields_html = ""
            if d.get("fields"):
                field_items = []
                for key, value in d["fields"].items():
                    if value:
                        label = key.replace("_", " ").title()
                        field_items.append(f'<span style="background:#e9d5ff;color:#7c3aed;padding:2px 8px;border-radius:4px;font-size:0.8rem;margin-right:5px;">{label}: {value}</span>')
                if field_items:
                    fields_html = f'<div style="margin-top:8px;">{"".join(field_items)}</div>'
            
            bg_color = "#fefce8" if is_custom else "#f5f3ff"
            border_color = "#fde047" if is_custom else "#c4b5fd"
            
            deliverables_items += f'''
            <div style="padding:12px 15px;background:{bg_color};border:1px solid {border_color};border-radius:8px;margin-bottom:10px;">
                <div style="display:flex;align-items:center;">
                    <span style="color:#22c55e;margin-right:10px;font-size:1.2em;">✓</span>
                    <strong style="color:#1f2937;">{d.get("name", "")}</strong>
                    {badge}
                </div>
                {f'<p style="margin:5px 0 0 28px;color:#6b7280;font-size:0.9rem;">{d.get("description", "")}</p>' if d.get("description") else ''}
                {fields_html}
            </div>
            '''
        
        deliverables_html = f'''
        <div style="margin:25px 0;">
            <h2 style="font-size:1.2rem;color:#2d3748;margin-bottom:15px;display:flex;align-items:center;">
                <span style="margin-right:8px;">📦</span> Finalized Deliverables ({len(deliverables)} items)
            </h2>
            {deliverables_items}
        </div>
        '''
    else:
        deliverables_html = '''
        <div style="margin:25px 0;">
            <h2 style="font-size:1.2rem;color:#2d3748;margin-bottom:15px;display:flex;align-items:center;">
                <span style="margin-right:8px;">📦</span> Finalized Deliverables
            </h2>
            <div style="padding:20px;background:#f7fafc;border-radius:8px;text-align:center;color:#718096;">
                <p>No deliverables were selected for this project.</p>
            </div>
        </div>
        '''
    
    # Equipment requirements
    equipment_items = []
    drone_events = [e.get("event_type") for e in quote_events if e.get("drone")]
    led_events = [e.get("event_type") for e in quote_events if e.get("led_walls")]
    stream_events = [e.get("event_type") for e in quote_events if e.get("live_stream")]
    
    if drone_events:
        equipment_items.append(f'<span style="background:#dbeafe;color:#1d4ed8;padding:8px 15px;border-radius:6px;margin-right:10px;margin-bottom:10px;display:inline-block;">🚁 Drone Coverage ({", ".join(drone_events)})</span>')
    if led_events:
        equipment_items.append(f'<span style="background:#f3e8ff;color:#7c3aed;padding:8px 15px;border-radius:6px;margin-right:10px;margin-bottom:10px;display:inline-block;">📺 LED Walls ({", ".join(led_events)})</span>')
    if stream_events:
        equipment_items.append(f'<span style="background:#dcfce7;color:#16a34a;padding:8px 15px;border-radius:6px;margin-right:10px;margin-bottom:10px;display:inline-block;">📡 Live Streaming ({", ".join(stream_events)})</span>')
    
    equipment_html = ""
    if equipment_items:
        equipment_html = f'''
        <div style="margin:25px 0;">
            <h2 style="font-size:1.2rem;color:#2d3748;margin-bottom:15px;display:flex;align-items:center;">
                <span style="margin-right:8px;">⚙️</span> Equipment Requirements
            </h2>
            <div style="display:flex;flex-wrap:wrap;">
                {"".join(equipment_items)}
            </div>
        </div>
        '''
    
    html = f'''
    <!DOCTYPE html>
    <html>
    <head>
        <meta charset="UTF-8">
        <title>Production Sheet - {client.get("customer_name", "")}</title>
        <link href="https://fonts.googleapis.com/css2?family=Playfair+Display:wght@400;600;700&family=Inter:wght@300;400;500;600;700&display=swap" rel="stylesheet">
        <style>
            * {{
                margin: 0;
                padding: 0;
                box-sizing: border-box;
            }}
            
            body {{
                font-family: 'Inter', sans-serif;
                background: #f8fafc;
                color: #1f2937;
                line-height: 1.6;
            }}
            
            .page {{
                max-width: 900px;
                margin: 0 auto;
                padding: 40px;
                background: white;
            }}
            
            .header {{
                text-align: center;
                padding-bottom: 25px;
                border-bottom: 3px solid #2d3748;
                margin-bottom: 25px;
            }}
            
            .logo {{
                font-family: 'Playfair Display', serif;
                font-size: 2rem;
                font-weight: 700;
                color: #1a202c;
                letter-spacing: 2px;
            }}
            
            .tagline {{
                font-style: italic;
                color: #718096;
                margin-top: 5px;
                font-size: 0.95rem;
            }}
            
            .doc-title {{
                background: linear-gradient(135deg, #059669 0%, #10b981 100%);
                color: white;
                padding: 15px 30px;
                border-radius: 8px;
                text-align: center;
                font-size: 1.3rem;
                font-weight: 600;
                margin: 20px 0;
                letter-spacing: 1px;
            }}
            
            .status-badge {{
                display: inline-block;
                background: #dcfce7;
                color: #166534;
                padding: 5px 15px;
                border-radius: 20px;
                font-size: 0.85rem;
                font-weight: 600;
                margin-top: 10px;
            }}
            
            .client-info {{
                background: #f8fafc;
                padding: 20px;
                border-radius: 8px;
                margin: 20px 0;
                display: grid;
                grid-template-columns: repeat(2, 1fr);
                gap: 15px;
            }}
            
            .client-info-item {{
                display: flex;
                flex-direction: column;
            }}
            
            .client-info-label {{
                font-size: 0.75rem;
                color: #6b7280;
                text-transform: uppercase;
                letter-spacing: 0.5px;
                margin-bottom: 3px;
            }}
            
            .client-info-value {{
                font-weight: 600;
                color: #1f2937;
            }}
            
            .footer {{
                text-align: center;
                margin-top: 40px;
                padding-top: 20px;
                border-top: 1px solid #e5e7eb;
                color: #9ca3af;
                font-size: 0.85rem;
            }}
            
            .internal-note {{
                background: #fef3c7;
                border: 1px solid #fcd34d;
                padding: 12px 15px;
                border-radius: 6px;
                margin-top: 20px;
                font-size: 0.9rem;
                color: #92400e;
            }}
            
            @media print {{
                body {{
                    -webkit-print-color-adjust: exact;
                    print-color-adjust: exact;
                }}
                .page {{
                    padding: 20px;
                    max-width: none;
                }}
            }}
        </style>
    </head>
    <body>
        <div class="page">
            <!-- Header -->
            <div class="header">
                <div class="logo">LIGHTBUCKET PRODUCTIONS</div>
                <div class="tagline">"Crafting memories, one love at a time."</div>
            </div>
            
            <!-- Document Title -->
            <div class="doc-title">
                PRODUCTION HANDOFF SHEET
            </div>
            
            <!-- Client Information -->
            <div class="client-info">
                <div class="client-info-item">
                    <span class="client-info-label">Client</span>
                    <span class="client-info-value">{client.get("customer_name", "")}</span>
                </div>
                <div class="client-info-item">
                    <span class="client-info-label">Primary Event Date</span>
                    <span class="client-info-value">{format_date(client.get("event_date", ""))}</span>
                </div>
                <div class="client-info-item">
                    <span class="client-info-label">Location</span>
                    <span class="client-info-value">{client.get("location", "")}</span>
                </div>
                <div class="client-info-item">
                    <span class="client-info-label">Total Events</span>
                    <span class="client-info-value">{len(quote_events)} event(s)</span>
                </div>
                <div class="client-info-item">
                    <span class="client-info-label">Sales Agent</span>
                    <span class="client-info-value">{client.get("sales_agent_name", "")}</span>
                </div>
                <div class="client-info-item">
                    <span class="client-info-label">Status</span>
                    <span class="status-badge">✓ CONFIRMED & LOCKED</span>
                </div>
            </div>
            
            <!-- Production Notes (from Sales Team) -->
            <div style="margin:25px 0;background:#fef3c7;border:2px solid #f59e0b;border-radius:8px;padding:20px;">
                <h2 style="font-size:1.2rem;color:#92400e;margin-bottom:15px;display:flex;align-items:center;">
                    <span style="margin-right:8px;">📝</span> Production Direction Notes
                </h2>
                <div style="background:white;padding:15px;border-radius:6px;color:#1f2937;white-space:pre-wrap;line-height:1.8;">
                    {client.get("production_notes", "No notes provided.")}
                </div>
            </div>
            
            <!-- Resource Allocation -->
            {resource_table_html}
            
            <!-- Deliverables -->
            {deliverables_html}
            
            <!-- Equipment Requirements -->
            {equipment_html}
            
            <!-- Internal Note -->
            <div class="internal-note">
                <strong>⚠️ Internal Document:</strong> This is a finalized production scope. Any changes require sales team approval and client re-confirmation.
            </div>
            
            <!-- Footer -->
            <div class="footer">
                <p>Generated on {generated_date} | www.lightbucketproductions.com</p>
                <p style="margin-top:5px;">For internal production team use only</p>
            </div>
        </div>
    </body>
    </html>
    '''
    return html

# Include router and middleware
app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)

logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(name)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)

@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()
