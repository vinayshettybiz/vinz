from fastapi import FastAPI, APIRouter, HTTPException, Depends, status, Header
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
from pathlib import Path
from pydantic import BaseModel, Field, ConfigDict, EmailStr
from typing import List, Optional, Any
import uuid
from datetime import datetime, timezone, timedelta
import jwt
import bcrypt
import secrets

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# MongoDB connection
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

# JWT Configuration
JWT_SECRET = os.environ['JWT_SECRET']
JWT_ALGORITHM = "HS256"
JWT_EXPIRATION_HOURS = 24

# API Key for import endpoint
IMPORT_API_KEY = os.environ.get('IMPORT_API_KEY', 'lb-import-' + secrets.token_hex(16))

security = HTTPBearer()

# Create the main app
app = FastAPI(title="Lightbucket CRM API")

# Create a router with the /api prefix
api_router = APIRouter(prefix="/api")

# ============== MODELS ==============

# User Roles
ROLES = ["admin", "crm_manager", "photo_editor", "video_editor", "album_designer", "accounts"]

class UserBase(BaseModel):
    email: EmailStr
    name: str
    role: str
    phone: Optional[str] = None
    is_active: bool = True

class UserCreate(BaseModel):
    email: EmailStr
    name: str
    password: str
    role: str
    phone: Optional[str] = None

class UserLogin(BaseModel):
    email: EmailStr
    password: str

class User(UserBase):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class UserResponse(BaseModel):
    id: str
    email: str
    name: str
    role: str
    phone: Optional[str] = None
    is_active: bool

# Client Models
class DeliverableStatus(BaseModel):
    candid_photos: bool = False
    candid_film: bool = False
    reels: bool = False
    albums: bool = False

# Models for imported client data from Sales Dashboard
class ServiceOffered(BaseModel):
    service_name: str
    details: Optional[str] = None

class EventItem(BaseModel):
    event_type: str
    event_date: Optional[str] = None
    special_requirements: Optional[str] = None

class AllocationItem(BaseModel):
    event_type: str
    service: str
    quantity: int = 1

class ClientImport(BaseModel):
    """Schema for importing clients from Sales Dashboard"""
    client_id: str
    customer_name: str
    email: str
    phone: str
    event_date: str
    events: Optional[str] = None
    location: Optional[str] = None
    sales_agent_name: Optional[str] = None
    status: Optional[str] = "Closed"
    payment_pending: Optional[bool] = True  # True = payment pending, False = 90% received
    services_offered: Optional[List[ServiceOffered]] = []
    events_list: Optional[List[EventItem]] = []
    allocations: Optional[List[AllocationItem]] = []
    synced_at: Optional[str] = None

class ClientBase(BaseModel):
    name: str
    wedding_date: str
    event_type: str  # Wedding / Reception / Multiple days
    phone: str
    email: EmailStr
    sales_person: str
    package_type: str
    deliverables: DeliverableStatus
    notes: Optional[str] = None

class ClientCreate(ClientBase):
    pass

class Client(ClientBase):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    status: str = "shoot_completed"  # shoot_completed, post_production, partially_delivered, fully_delivered, closed
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    updated_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

# Deadline Change Log Model
class DeadlineChangeLog(BaseModel):
    changed_at: str
    changed_by_id: str
    changed_by_name: str
    old_deadline: Optional[str] = None
    new_deadline: str
    reason: str

# Photo Task Models
class PhotoTaskBase(BaseModel):
    client_id: str
    task_name: str  # traditional_set, full_set, correction_set, extra_set
    total_photos_shot: int
    photos_selected: int
    assigned_editor_id: Optional[str] = None
    assigned_editor_name: Optional[str] = None
    assigned_date: Optional[str] = None  # Date when editor is assigned, editable
    delivery_deadline: Optional[str] = None
    notes: Optional[str] = None

class PhotoTaskCreate(PhotoTaskBase):
    pass

class PhotoTask(PhotoTaskBase):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    status: str = "not_started"  # not_started, in_progress, review, completed
    start_date: Optional[str] = None
    completed_date: Optional[str] = None
    revision_count: int = 0
    deadline_change_history: List[dict] = []  # Log of all deadline changes
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

# Video Task Statuses (Strict Order)
VIDEO_STATUSES = [
    "not_started",
    "in_progress",
    "first_draft_sent",  # SLA MET at this point
    "awaiting_client_response",  # SLA PAUSED
    "correction_in_progress",  # SLA RESUMES
    "client_correction_awaiting",  # SLA PAUSED
    "color_grade_in_progress",  # Separate 3-day SLA starts
    "final_submission"
]

# Video Task Models
class VideoTaskBase(BaseModel):
    client_id: str
    video_type: str  # film, reel, teaser, long_film, highlight
    expected_duration_minutes: Optional[int] = None  # Expected/target duration for the video
    assigned_editor_id: Optional[str] = None
    assigned_editor_name: Optional[str] = None
    assigned_date: Optional[str] = None  # Date when editor is assigned, editable
    delivery_deadline: Optional[str] = None
    notes: Optional[str] = None

class VideoTaskCreate(VideoTaskBase):
    pass

class VideoTask(VideoTaskBase):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    status: str = "not_started"
    start_date: Optional[str] = None
    completed_date: Optional[str] = None
    
    # SLA Tracking
    sla_start_date: Optional[str] = None  # When SLA timer started
    sla_paused_at: Optional[str] = None  # Timestamp when SLA was paused
    sla_total_paused_days: int = 0  # Total days SLA was paused
    sla_met: bool = False  # True when first_draft_sent is reached
    sla_met_date: Optional[str] = None  # Date when SLA was met
    
    # Color Grade SLA (3 days)
    color_grade_sla_start: Optional[str] = None
    color_grade_sla_deadline: Optional[str] = None
    
    # Correction tracking
    correction_count: int = 0  # Max 2 allowed
    correction_blocked: bool = False  # True after 2 corrections
    
    # Final duration (mandatory on completion)
    final_duration_minutes: Optional[int] = None
    
    deadline_change_history: List[dict] = []
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

# Album Statuses (Strict Order)
ALBUM_STATUSES = [
    "not_assigned",
    "in_progress",  # Designer started work
    "awaiting_client_feedback",  # SLA PAUSED
    "changes_in_progress",  # Client requested changes
    "approved",  # Client approved
    "sent_for_printing",  # Sent to printer
    "received_from_printer",  # Received back
    "delivered"  # Delivered to client
]

# Album Models
class AlbumBase(BaseModel):
    client_id: str
    album_type: str  # premium, coffee_table, parent_album
    album_size: str
    pages: int
    assigned_designer_id: Optional[str] = None
    assigned_designer_name: Optional[str] = None
    assigned_date: Optional[str] = None  # Date when designer is assigned
    delivery_deadline: Optional[str] = None  # Default 10 days from assigned date
    notes: Optional[str] = None

class AlbumCreate(AlbumBase):
    pass

class Album(AlbumBase):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    status: str = "not_assigned"
    
    # SLA Tracking
    sla_start_date: Optional[str] = None
    sla_paused_at: Optional[str] = None
    sla_total_paused_days: int = 0
    
    # Completion tracking
    completed_date: Optional[str] = None  # Submit date
    
    # Revision tracking
    revision_count: int = 0
    delay_reason: Optional[str] = None  # client_delay, internal_delay, vendor_delay
    
    deadline_change_history: List[dict] = []
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

# HDD Record Models
class HDDRecordBase(BaseModel):
    client_id: str
    hdd_provided: bool = False
    hdd_returned: bool = False
    date_returned: Optional[str] = None
    storage_location: Optional[str] = None
    notes: Optional[str] = None

class HDDRecordCreate(HDDRecordBase):
    pass

class HDDRecord(HDDRecordBase):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    data_deletion_date: Optional[str] = None
    data_purged: bool = False
    purge_confirmed_by: Optional[str] = None
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

# Notification Model
class Notification(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    type: str  # sla_breach, album_pending, feedback_pending, hdd_not_returned, data_deletion
    message: str
    client_id: Optional[str] = None
    client_name: Optional[str] = None
    is_read: bool = False
    priority: str = "medium"  # low, medium, high
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

# ============== AUTH HELPERS ==============

def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode('utf-8'), bcrypt.gensalt()).decode('utf-8')

def verify_password(password: str, hashed: str) -> bool:
    return bcrypt.checkpw(password.encode('utf-8'), hashed.encode('utf-8'))

def create_token(user_id: str, email: str, role: str) -> str:
    payload = {
        "user_id": user_id,
        "email": email,
        "role": role,
        "exp": datetime.now(timezone.utc) + timedelta(hours=JWT_EXPIRATION_HOURS)
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM)

async def get_current_user(credentials: HTTPAuthorizationCredentials = Depends(security)):
    try:
        token = credentials.credentials
        payload = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGORITHM])
        user = await db.users.find_one({"id": payload["user_id"]}, {"_id": 0})
        if not user:
            raise HTTPException(status_code=401, detail="User not found")
        return user
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Token expired")
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=401, detail="Invalid token")

def require_roles(allowed_roles: List[str]):
    async def role_checker(user: dict = Depends(get_current_user)):
        if user["role"] not in allowed_roles:
            raise HTTPException(status_code=403, detail="Insufficient permissions")
        return user
    return role_checker

# ============== AUTH ROUTES ==============

@api_router.post("/auth/register")
async def register(user_data: UserCreate):
    # Check if user exists
    existing = await db.users.find_one({"email": user_data.email})
    if existing:
        raise HTTPException(status_code=400, detail="Email already registered")
    
    if user_data.role not in ROLES:
        raise HTTPException(status_code=400, detail=f"Invalid role. Must be one of: {ROLES}")
    
    user = User(
        email=user_data.email,
        name=user_data.name,
        role=user_data.role,
        phone=user_data.phone
    )
    user_dict = user.model_dump()
    user_dict["password_hash"] = hash_password(user_data.password)
    user_dict["created_at"] = user_dict["created_at"].isoformat()
    
    insert_dict = {**user_dict}
    await db.users.insert_one(insert_dict)
    
    token = create_token(user.id, user.email, user.role)
    return {"token": token, "user": UserResponse(**user_dict)}

@api_router.post("/auth/login")
async def login(credentials: UserLogin):
    user = await db.users.find_one({"email": credentials.email}, {"_id": 0})
    if not user or not verify_password(credentials.password, user.get("password_hash", "")):
        raise HTTPException(status_code=401, detail="Invalid credentials")
    
    if not user.get("is_active", True):
        raise HTTPException(status_code=401, detail="Account is disabled")
    
    token = create_token(user["id"], user["email"], user["role"])
    return {"token": token, "user": UserResponse(**user)}

@api_router.get("/auth/me", response_model=UserResponse)
async def get_me(user: dict = Depends(get_current_user)):
    return UserResponse(**user)

# ============== USER ROUTES ==============

@api_router.get("/users", response_model=List[UserResponse])
async def get_users(user: dict = Depends(require_roles(["admin", "crm_manager"]))):
    users = await db.users.find({}, {"_id": 0, "password_hash": 0}).to_list(1000)
    return [UserResponse(**u) for u in users]

@api_router.get("/users/editors")
async def get_editors(user: dict = Depends(get_current_user)):
    """Get all editors (photo, video, album) for assignment dropdowns"""
    editors = await db.users.find(
        {"role": {"$in": ["photo_editor", "video_editor", "album_designer"]}},
        {"_id": 0, "password_hash": 0}
    ).to_list(1000)
    return editors

@api_router.post("/users", response_model=UserResponse)
async def create_user(user_data: UserCreate, user: dict = Depends(require_roles(["admin"]))):
    existing = await db.users.find_one({"email": user_data.email})
    if existing:
        raise HTTPException(status_code=400, detail="Email already registered")
    
    new_user = User(
        email=user_data.email,
        name=user_data.name,
        role=user_data.role,
        phone=user_data.phone
    )
    user_dict = new_user.model_dump()
    user_dict["password_hash"] = hash_password(user_data.password)
    user_dict["created_at"] = user_dict["created_at"].isoformat()
    
    insert_dict = {**user_dict}
    await db.users.insert_one(insert_dict)
    return UserResponse(**user_dict)

@api_router.put("/users/{user_id}")
async def update_user(user_id: str, updates: dict, user: dict = Depends(require_roles(["admin"]))):
    updates.pop("password_hash", None)
    updates.pop("id", None)
    result = await db.users.update_one({"id": user_id}, {"$set": updates})
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="User not found")
    updated = await db.users.find_one({"id": user_id}, {"_id": 0, "password_hash": 0})
    return updated

@api_router.delete("/users/{user_id}")
async def delete_user(user_id: str, user: dict = Depends(require_roles(["admin"]))):
    result = await db.users.delete_one({"id": user_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="User not found")
    return {"message": "User deleted"}

# ============== CLIENT ROUTES ==============

# API Key verification for import endpoint
async def verify_api_key(x_api_key: str = Header(..., alias="X-API-Key")):
    if x_api_key != IMPORT_API_KEY:
        raise HTTPException(status_code=401, detail="Invalid API key")
    return True

@api_router.post("/clients/import")
async def import_client(client_data: ClientImport, _: bool = Depends(verify_api_key)):
    """
    Import client from Sales Dashboard.
    Requires X-API-Key header for authentication.
    """
    # Check if client already exists (by client_id from sales system)
    existing = await db.clients.find_one({"source_id": client_data.client_id})
    
    # Determine deliverables from services_offered
    deliverables = {
        "candid_photos": False,
        "candid_film": False,
        "reels": False,
        "albums": False
    }
    for service in (client_data.services_offered or []):
        service_lower = service.service_name.lower()
        if "photo" in service_lower:
            deliverables["candid_photos"] = True
        if "video" in service_lower or "film" in service_lower or "cinemat" in service_lower:
            deliverables["candid_film"] = True
        if "reel" in service_lower:
            deliverables["reels"] = True
        if "album" in service_lower:
            deliverables["albums"] = True
    
    # Build client document
    client_doc = {
        "id": existing["id"] if existing else str(uuid.uuid4()),
        "source_id": client_data.client_id,  # ID from sales system
        "name": client_data.customer_name,
        "wedding_date": client_data.event_date,
        "event_type": client_data.events or "Wedding",
        "phone": client_data.phone,
        "email": client_data.email,
        "sales_person": client_data.sales_agent_name or "",
        "package_type": "",
        "deliverables": deliverables,
        "notes": None,
        "status": "shoot_completed",
        # Additional fields from sales dashboard
        "location": client_data.location,
        "sales_status": client_data.status,
        "payment_pending": client_data.payment_pending if client_data.payment_pending is not None else True,
        "services_offered": [s.model_dump() for s in (client_data.services_offered or [])],
        "events_list": [e.model_dump() for e in (client_data.events_list or [])],
        "allocations": [a.model_dump() for a in (client_data.allocations or [])],
        "synced_at": client_data.synced_at or datetime.now(timezone.utc).isoformat(),
        "updated_at": datetime.now(timezone.utc).isoformat(),
    }
    
    if existing:
        # Update existing client
        await db.clients.update_one(
            {"source_id": client_data.client_id},
            {"$set": client_doc}
        )
        action = "updated"
    else:
        # Create new client
        client_doc["created_at"] = datetime.now(timezone.utc).isoformat()
        insert_doc = {**client_doc}
        await db.clients.insert_one(insert_doc)
        
        # Auto-create HDD record
        try:
            wedding_dt = datetime.strptime(client_data.event_date, "%Y-%m-%d")
            deletion_date = (wedding_dt + timedelta(days=180)).strftime("%Y-%m-%d")
        except:
            deletion_date = None
        
        hdd_record = {
            "id": str(uuid.uuid4()),
            "client_id": client_doc["id"],
            "hdd_provided": False,
            "hdd_returned": False,
            "date_returned": None,
            "storage_location": None,
            "notes": None,
            "data_deletion_date": deletion_date,
            "data_purged": False,
            "purge_confirmed_by": None,
            "created_at": datetime.now(timezone.utc).isoformat()
        }
        hdd_insert = {**hdd_record}
        await db.hdd_records.insert_one(hdd_insert)
        action = "created"
    
    return {
        "success": True,
        "action": action,
        "client_id": client_doc["id"],
        "message": f"Client '{client_data.customer_name}' {action} successfully"
    }

@api_router.get("/clients/import/config")
async def get_import_config(user: dict = Depends(require_roles(["admin"]))):
    """Get the API key and endpoint URL for configuring the Sales Dashboard integration."""
    return {
        "api_key": IMPORT_API_KEY,
        "endpoint": "/api/clients/import",
        "method": "POST",
        "headers": {
            "X-API-Key": IMPORT_API_KEY,
            "Content-Type": "application/json"
        }
    }

# Bulk import model
class BulkImportRow(BaseModel):
    client_name: str
    wedding_date: Optional[str] = None
    cp_status: Optional[str] = None  # Candid Photos status
    cv_status: Optional[str] = None  # Candid Video status
    cp_deadline: Optional[str] = None
    cv_deadline: Optional[str] = None
    tp_status: Optional[str] = None  # Traditional Photos
    tv_status: Optional[str] = None  # Traditional Video
    album_status: Optional[str] = None
    editor: Optional[str] = None
    remarks: Optional[str] = None

class BulkImportRequest(BaseModel):
    rows: List[BulkImportRow]

def parse_status(status_str: str) -> str:
    """Map Excel status values to system status values"""
    if not status_str:
        return None
    status_lower = status_str.lower().strip()
    
    # Status mappings
    mappings = {
        'completed': 'completed',
        'in progress': 'in_progress',
        'in_progress': 'in_progress',
        'yet to start': 'not_started',
        'yettostart': 'not_started',
        'not started': 'not_started',
        'n/a': None,
        'na': None,
        'closed': 'completed',
        'selection in progress': 'selection_in_progress',
        'sent for printing': 'sent_for_printing',
        'design in progress': 'changes_in_progress',
        'awaiting feedback': 'awaiting_client_feedback',
        'ready to share': 'approved',
        'copying': 'in_progress',
        'awaiting harddrive': 'awaiting_client_feedback',
        'awaiting hdd': 'awaiting_client_feedback',
    }
    
    return mappings.get(status_lower, 'in_progress')

def parse_date(date_str: str) -> Optional[str]:
    """Parse various date formats to YYYY-MM-DD"""
    if not date_str or date_str.lower() in ['n/a', 'na', 'completed', '']:
        return None
    try:
        # Try different formats
        for fmt in ['%Y-%m-%d', '%d-%m-%Y', '%d/%m/%Y', '%m/%d/%Y']:
            try:
                dt = datetime.strptime(date_str, fmt)
                return dt.strftime('%Y-%m-%d')
            except:
                continue
        # Try to parse as Excel serial number
        if date_str.isdigit() or (date_str.replace('.', '').isdigit()):
            serial = float(date_str)
            # Excel serial date starts from 1900-01-01
            base_date = datetime(1899, 12, 30)
            result_date = base_date + timedelta(days=serial)
            return result_date.strftime('%Y-%m-%d')
    except:
        pass
    return None

@api_router.post("/clients/bulk-import")
async def bulk_import_clients(data: BulkImportRequest, user: dict = Depends(require_roles(["admin"]))):
    """
    Bulk import clients from Excel data.
    Creates clients, photo tasks, video tasks, and albums based on the imported data.
    """
    imported = []
    errors = []
    
    # Get all photo and video editors for assignment
    editors = await db.users.find({"role": {"$in": ["photo_editor", "video_editor"]}}, {"_id": 0}).to_list(100)
    editor_map = {e["name"].lower(): e for e in editors}
    
    for idx, row in enumerate(data.rows):
        try:
            client_name = row.client_name.strip()
            if not client_name:
                continue
            
            # Check if client already exists
            existing = await db.clients.find_one({"name": {"$regex": f"^{client_name}$", "$options": "i"}})
            if existing:
                errors.append(f"Row {idx+1}: Client '{client_name}' already exists")
                continue
            
            # Determine deliverables based on status fields
            has_cp = row.cp_status and row.cp_status.lower() not in ['n/a', 'na', '']
            has_cv = row.cv_status and row.cv_status.lower() not in ['n/a', 'na', '']
            has_tp = row.tp_status and row.tp_status.lower() not in ['n/a', 'na', '']
            has_tv = row.tv_status and row.tv_status.lower() not in ['n/a', 'na', '']
            has_album = row.album_status and row.album_status.lower() not in ['n/a', 'na', '', 'closed']
            
            # Parse wedding date
            wedding_date = parse_date(row.wedding_date)
            if not wedding_date:
                wedding_date = datetime.now().strftime('%Y-%m-%d')
            
            # Create client
            client_id = str(uuid.uuid4())
            client = {
                "id": client_id,
                "name": client_name,
                "wedding_date": wedding_date,
                "email": "",
                "phone": "",
                "deliverables": {
                    "candid_photos": has_cp or has_tp,
                    "candid_film": has_cv or has_tv,
                    "reels": False,
                    "albums": has_album or (row.album_status and row.album_status.lower() == 'closed')
                },
                "status": "post_production",
                "source": "bulk_import",
                "payment_pending": False,
                "notes": row.remarks or "",
                "created_at": datetime.now(timezone.utc).isoformat(),
                "updated_at": datetime.now(timezone.utc).isoformat()
            }
            
            await db.clients.insert_one({**client})
            
            # Create HDD record
            try:
                wedding_dt = datetime.strptime(wedding_date, "%Y-%m-%d")
                deletion_date = (wedding_dt + timedelta(days=180)).strftime("%Y-%m-%d")
            except:
                deletion_date = None
            
            hdd_record = {
                "id": str(uuid.uuid4()),
                "client_id": client_id,
                "hdd_serial": "",
                "hdd_received": True,
                "hdd_returned": False,
                "data_deletion_date": deletion_date,
                "data_deleted": False,
                "created_at": datetime.now(timezone.utc).isoformat()
            }
            await db.hdd_records.insert_one({**hdd_record})
            
            # Find editor if specified
            editor_id = None
            editor_name = None
            if row.editor:
                editor_key = row.editor.lower().strip()
                for name, editor in editor_map.items():
                    if editor_key in name or name in editor_key:
                        editor_id = editor["id"]
                        editor_name = editor["name"]
                        break
            
            # Create photo task if applicable
            if has_cp or has_tp:
                photo_status = parse_status(row.cp_status) or 'not_started'
                cp_deadline = parse_date(row.cp_deadline)
                if not cp_deadline:
                    cp_deadline = (datetime.strptime(wedding_date, "%Y-%m-%d") + timedelta(days=25)).strftime("%Y-%m-%d")
                
                photo_task = {
                    "id": str(uuid.uuid4()),
                    "client_id": client_id,
                    "client_name": client_name,
                    "task_name": "Full Set" if has_cp else "Traditional Photos",
                    "photo_count": 0,
                    "assigned_editor_id": editor_id,
                    "assigned_editor_name": editor_name,
                    "assigned_date": datetime.now().strftime("%Y-%m-%d"),
                    "delivery_deadline": cp_deadline,
                    "deadline_history": [],
                    "status": photo_status,
                    "completed_date": datetime.now().strftime("%Y-%m-%d") if photo_status == 'completed' else None,
                    "remarks": "",
                    "created_at": datetime.now(timezone.utc).isoformat()
                }
                await db.photo_tasks.insert_one({**photo_task})
            
            # Create video task if applicable
            if has_cv or has_tv:
                video_status = parse_status(row.cv_status) or 'not_started'
                cv_deadline = parse_date(row.cv_deadline)
                if not cv_deadline:
                    cv_deadline = (datetime.strptime(wedding_date, "%Y-%m-%d") + timedelta(days=60)).strftime("%Y-%m-%d")
                
                video_task = {
                    "id": str(uuid.uuid4()),
                    "client_id": client_id,
                    "client_name": client_name,
                    "video_type": "wedding_film" if has_cv else "traditional",
                    "assigned_editor_id": editor_id,
                    "assigned_editor_name": editor_name,
                    "assigned_date": datetime.now().strftime("%Y-%m-%d"),
                    "delivery_deadline": cv_deadline,
                    "deadline_history": [],
                    "sla_start_date": datetime.now().strftime("%Y-%m-%d"),
                    "sla_paused_at": None,
                    "sla_total_paused_days": 0,
                    "status": video_status,
                    "correction_count": 0,
                    "correction_blocked": False,
                    "completed_date": datetime.now().strftime("%Y-%m-%d") if video_status == 'completed' else None,
                    "final_duration_minutes": None,
                    "expected_duration_minutes": None,
                    "created_at": datetime.now(timezone.utc).isoformat()
                }
                await db.video_tasks.insert_one({**video_task})
            
            # Create album task if applicable
            if has_album or (row.album_status and row.album_status.lower() == 'closed'):
                album_status_str = row.album_status.lower().strip() if row.album_status else ''
                
                # Map album status
                album_status_map = {
                    'closed': 'delivered',
                    'completed': 'delivered',
                    'selection in progress': 'in_progress',
                    'sent for printing': 'sent_for_printing',
                    'design in progress': 'changes_in_progress',
                    'yet to start': 'not_assigned',
                    'in progress': 'in_progress',
                    'awaiting feedback': 'awaiting_client_feedback',
                    'ready to share': 'approved',
                }
                album_status = album_status_map.get(album_status_str, 'not_assigned')
                
                album = {
                    "id": str(uuid.uuid4()),
                    "client_id": client_id,
                    "client_name": client_name,
                    "album_type": "premium",
                    "album_size": "12x36",
                    "pages": 40,
                    "assigned_designer_id": None,
                    "assigned_designer_name": None,
                    "assigned_date": datetime.now().strftime("%Y-%m-%d"),
                    "delivery_deadline": (datetime.strptime(wedding_date, "%Y-%m-%d") + timedelta(days=90)).strftime("%Y-%m-%d"),
                    "completed_date": datetime.now().strftime("%Y-%m-%d") if album_status == 'delivered' else None,
                    "status": album_status,
                    "sla_breach": False,
                    "remarks": "",
                    "created_at": datetime.now(timezone.utc).isoformat()
                }
                await db.albums.insert_one({**album})
            
            imported.append(client_name)
            
        except Exception as e:
            errors.append(f"Row {idx+1}: Error importing '{row.client_name}': {str(e)}")
    
    return {
        "success": True,
        "imported_count": len(imported),
        "imported_clients": imported,
        "errors": errors
    }

@api_router.get("/clients")
async def get_clients(user: dict = Depends(get_current_user)):
    clients = await db.clients.find({}, {"_id": 0}).to_list(1000)
    return clients
    return clients

@api_router.get("/clients/{client_id}")
async def get_client(client_id: str, user: dict = Depends(get_current_user)):
    client = await db.clients.find_one({"id": client_id}, {"_id": 0})
    if not client:
        raise HTTPException(status_code=404, detail="Client not found")
    return client

@api_router.post("/clients")
async def create_client(client_data: ClientCreate, user: dict = Depends(require_roles(["admin", "crm_manager"]))):
    client = Client(**client_data.model_dump())
    client_dict = client.model_dump()
    client_dict["created_at"] = client_dict["created_at"].isoformat()
    client_dict["updated_at"] = client_dict["updated_at"].isoformat()
    
    # Create a copy for insertion to avoid ObjectId mutation
    insert_dict = {**client_dict}
    await db.clients.insert_one(insert_dict)
    
    # Auto-create HDD record with deletion date (wedding date + 6 months)
    try:
        wedding_dt = datetime.strptime(client_data.wedding_date, "%Y-%m-%d")
        deletion_date = (wedding_dt + timedelta(days=180)).strftime("%Y-%m-%d")
    except:
        deletion_date = None
    
    hdd_record = HDDRecord(
        client_id=client.id,
        data_deletion_date=deletion_date
    )
    hdd_dict = hdd_record.model_dump()
    hdd_dict["created_at"] = hdd_dict["created_at"].isoformat()
    hdd_insert = {**hdd_dict}
    await db.hdd_records.insert_one(hdd_insert)
    
    return client_dict

@api_router.put("/clients/{client_id}")
async def update_client(client_id: str, updates: dict, user: dict = Depends(require_roles(["admin", "crm_manager"]))):
    updates.pop("id", None)
    updates["updated_at"] = datetime.now(timezone.utc).isoformat()
    result = await db.clients.update_one({"id": client_id}, {"$set": updates})
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Client not found")
    updated = await db.clients.find_one({"id": client_id}, {"_id": 0})
    return updated

@api_router.delete("/clients/{client_id}")
async def delete_client(client_id: str, user: dict = Depends(require_roles(["admin"]))):
    result = await db.clients.delete_one({"id": client_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Client not found")
    # Also delete related records
    await db.photo_tasks.delete_many({"client_id": client_id})
    await db.video_tasks.delete_many({"client_id": client_id})
    await db.albums.delete_many({"client_id": client_id})
    await db.hdd_records.delete_many({"client_id": client_id})
    return {"message": "Client and related records deleted"}

# ============== PHOTO TASK ROUTES ==============

@api_router.get("/photo-tasks")
async def get_photo_tasks(user: dict = Depends(get_current_user)):
    query = {}
    # Photo editors only see their assigned tasks
    if user["role"] == "photo_editor":
        query["assigned_editor_id"] = user["id"]
    
    tasks = await db.photo_tasks.find(query, {"_id": 0}).to_list(1000)
    
    # Batch fetch clients to avoid N+1 queries
    if tasks:
        client_ids = list(set(task["client_id"] for task in tasks))
        clients = await db.clients.find({"id": {"$in": client_ids}}, {"_id": 0, "id": 1, "name": 1, "wedding_date": 1}).to_list(1000)
        client_map = {c["id"]: c for c in clients}
        
        for task in tasks:
            client = client_map.get(task["client_id"])
            task["client_name"] = client.get("name") if client else "Unknown"
            task["wedding_date"] = client.get("wedding_date") if client else None
    return tasks

@api_router.get("/photo-tasks/{task_id}")
async def get_photo_task(task_id: str, user: dict = Depends(get_current_user)):
    task = await db.photo_tasks.find_one({"id": task_id}, {"_id": 0})
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")
    return task

@api_router.post("/photo-tasks")
async def create_photo_task(task_data: PhotoTaskCreate, user: dict = Depends(require_roles(["admin", "crm_manager"]))):
    # Verify client exists
    client = await db.clients.find_one({"id": task_data.client_id})
    if not client:
        raise HTTPException(status_code=404, detail="Client not found")
    
    task = PhotoTask(**task_data.model_dump())
    
    # Set default deadline to 25 days from assigned_date or today
    base_date = datetime.strptime(task.assigned_date, "%Y-%m-%d") if task.assigned_date else datetime.now(timezone.utc)
    if not task.delivery_deadline:
        task.delivery_deadline = (base_date + timedelta(days=25)).strftime("%Y-%m-%d")
    
    # Set assigned_date to today if editor is assigned but date not provided
    if task_data.assigned_editor_id and not task.assigned_date:
        task.assigned_date = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    
    if task_data.assigned_editor_id:
        task.start_date = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    
    task_dict = task.model_dump()
    task_dict["created_at"] = task_dict["created_at"].isoformat()
    task_dict["deadline_change_history"] = []  # Initialize empty history
    insert_dict = {**task_dict}
    await db.photo_tasks.insert_one(insert_dict)
    return task_dict

@api_router.put("/photo-tasks/{task_id}")
async def update_photo_task(task_id: str, updates: dict, user: dict = Depends(get_current_user)):
    # Photo editors can only update status and sla_miss_remarks of their tasks
    if user["role"] == "photo_editor":
        task = await db.photo_tasks.find_one({"id": task_id})
        if not task or task.get("assigned_editor_id") != user["id"]:
            raise HTTPException(status_code=403, detail="Not authorized")
        # Only allow status and sla_miss_remarks updates
        allowed_updates = {}
        if "status" in updates:
            allowed_updates["status"] = updates["status"]
        if "sla_miss_remarks" in updates:
            allowed_updates["sla_miss_remarks"] = updates["sla_miss_remarks"]
        updates = allowed_updates
    
    updates.pop("id", None)
    
    # Get existing task for deadline change tracking
    existing = await db.photo_tasks.find_one({"id": task_id})
    if not existing:
        raise HTTPException(status_code=404, detail="Task not found")
    
    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    
    # Check if completing an overdue task - require remarks
    if updates.get("status") == "completed":
        deadline = existing.get("delivery_deadline")
        if deadline and deadline < today:
            # SLA is missed - require remarks
            sla_miss_remarks = updates.get("sla_miss_remarks")
            if not sla_miss_remarks:
                raise HTTPException(status_code=400, detail="Remarks are required when submitting an overdue project")
        updates["completed_date"] = today
    
    # Handle deadline change - require reason
    if "delivery_deadline" in updates and updates["delivery_deadline"] != existing.get("delivery_deadline"):
        deadline_change_reason = updates.pop("deadline_change_reason", None)
        if not deadline_change_reason:
            raise HTTPException(status_code=400, detail="Reason is required when changing deadline")
        
        # Create deadline change log entry
        change_log = {
            "changed_at": datetime.now(timezone.utc).isoformat(),
            "changed_by_id": user["id"],
            "changed_by_name": user["name"],
            "old_deadline": existing.get("delivery_deadline"),
            "new_deadline": updates["delivery_deadline"],
            "reason": deadline_change_reason
        }
        
        # Append to history
        history = existing.get("deadline_change_history", [])
        history.append(change_log)
        updates["deadline_change_history"] = history
    
    # Set assigned_date when editor is assigned if not already set
    if updates.get("assigned_editor_id") and updates.get("assigned_editor_id") != "":
        if not existing.get("assigned_date") and not updates.get("assigned_date"):
            updates["assigned_date"] = today
        if not existing.get("start_date"):
            updates["start_date"] = today
    
    result = await db.photo_tasks.update_one({"id": task_id}, {"$set": updates})
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Task not found")
    updated = await db.photo_tasks.find_one({"id": task_id}, {"_id": 0})
    return updated

@api_router.delete("/photo-tasks/{task_id}")
async def delete_photo_task(task_id: str, user: dict = Depends(require_roles(["admin", "crm_manager"]))):
    result = await db.photo_tasks.delete_one({"id": task_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Task not found")
    return {"message": "Task deleted"}

# ============== VIDEO TASK ROUTES ==============

@api_router.get("/video-tasks")
async def get_video_tasks(user: dict = Depends(get_current_user)):
    query = {}
    if user["role"] == "video_editor":
        query["assigned_editor_id"] = user["id"]
    
    tasks = await db.video_tasks.find(query, {"_id": 0}).to_list(1000)
    
    # Batch fetch clients to avoid N+1 queries
    if tasks:
        client_ids = list(set(task["client_id"] for task in tasks))
        clients = await db.clients.find({"id": {"$in": client_ids}}, {"_id": 0, "id": 1, "name": 1, "wedding_date": 1}).to_list(1000)
        client_map = {c["id"]: c for c in clients}
        
        for task in tasks:
            client = client_map.get(task["client_id"])
            task["client_name"] = client.get("name") if client else "Unknown"
            task["wedding_date"] = client.get("wedding_date") if client else None
    return tasks

@api_router.post("/video-tasks")
async def create_video_task(task_data: VideoTaskCreate, user: dict = Depends(require_roles(["admin", "crm_manager"]))):
    client = await db.clients.find_one({"id": task_data.client_id})
    if not client:
        raise HTTPException(status_code=404, detail="Client not found")
    
    task = VideoTask(**task_data.model_dump())
    
    # Set default deadline to 60 days from assigned_date or today
    base_date = datetime.strptime(task.assigned_date, "%Y-%m-%d") if task.assigned_date else datetime.now(timezone.utc)
    if not task.delivery_deadline:
        task.delivery_deadline = (base_date + timedelta(days=60)).strftime("%Y-%m-%d")
    
    # Set assigned_date to today if editor is assigned but date not provided
    if task_data.assigned_editor_id and not task.assigned_date:
        task.assigned_date = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    
    if task_data.assigned_editor_id:
        task.start_date = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    
    task_dict = task.model_dump()
    task_dict["created_at"] = task_dict["created_at"].isoformat()
    task_dict["deadline_change_history"] = []  # Initialize empty history
    insert_dict = {**task_dict}
    await db.video_tasks.insert_one(insert_dict)
    return task_dict

@api_router.put("/video-tasks/{task_id}")
async def update_video_task(task_id: str, updates: dict, user: dict = Depends(get_current_user)):
    # Get existing task
    existing = await db.video_tasks.find_one({"id": task_id})
    if not existing:
        raise HTTPException(status_code=404, detail="Task not found")
    
    # Video editors can update status and final_duration of their tasks
    if user["role"] == "video_editor":
        if existing.get("assigned_editor_id") != user["id"]:
            raise HTTPException(status_code=403, detail="Not authorized")
        # Allow status and final_duration updates
        allowed_updates = {}
        if "status" in updates:
            allowed_updates["status"] = updates["status"]
        if "final_duration_minutes" in updates:
            allowed_updates["final_duration_minutes"] = updates["final_duration_minutes"]
        updates = allowed_updates
    
    updates.pop("id", None)
    old_status = existing.get("status")
    new_status = updates.get("status")
    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    
    # Validate status transition (strict order)
    if new_status and new_status != old_status:
        # Validate new status is in allowed list
        if new_status not in VIDEO_STATUSES:
            raise HTTPException(status_code=400, detail=f"Invalid status. Must be one of: {VIDEO_STATUSES}")
        
        # Check correction limit (max 2 corrections)
        if new_status == "correction_in_progress":
            current_count = existing.get("correction_count", 0)
            if current_count >= 2:
                raise HTTPException(status_code=400, detail="Maximum 2 correction cycles reached. Admin intervention required.")
            updates["correction_count"] = current_count + 1
            if current_count + 1 >= 2:
                updates["correction_blocked"] = True
        
        # SLA Logic
        # Start SLA when moving to in_progress
        if new_status == "in_progress" and not existing.get("sla_start_date"):
            updates["sla_start_date"] = today
        
        # SLA MET when first draft is sent
        if new_status == "first_draft_sent" and not existing.get("sla_met"):
            updates["sla_met"] = True
            updates["sla_met_date"] = today
        
        # SLA PAUSED when awaiting client
        if new_status in ["awaiting_client_response", "client_correction_awaiting"]:
            if not existing.get("sla_paused_at"):
                updates["sla_paused_at"] = today
        
        # SLA RESUMES when correction starts
        if new_status == "correction_in_progress" and existing.get("sla_paused_at"):
            # Calculate paused days and add to total
            paused_at = existing.get("sla_paused_at")
            if paused_at:
                paused_days = (datetime.strptime(today, "%Y-%m-%d") - datetime.strptime(paused_at, "%Y-%m-%d")).days
                total_paused = existing.get("sla_total_paused_days", 0) + paused_days
                updates["sla_total_paused_days"] = total_paused
            updates["sla_paused_at"] = None  # Clear paused state
        
        # Color Grade SLA starts (3 days)
        if new_status == "color_grade_in_progress":
            updates["color_grade_sla_start"] = today
            color_deadline = (datetime.strptime(today, "%Y-%m-%d") + timedelta(days=3)).strftime("%Y-%m-%d")
            updates["color_grade_sla_deadline"] = color_deadline
        
        # Final submission - require duration
        if new_status == "final_submission":
            final_duration = updates.get("final_duration_minutes") or existing.get("final_duration_minutes")
            if not final_duration:
                raise HTTPException(status_code=400, detail="Final video duration is required to complete the task")
            updates["completed_date"] = today
    
    # Handle deadline change - require reason
    if "delivery_deadline" in updates and updates["delivery_deadline"] != existing.get("delivery_deadline"):
        deadline_change_reason = updates.pop("deadline_change_reason", None)
        if not deadline_change_reason:
            raise HTTPException(status_code=400, detail="Reason is required when changing deadline")
        
        change_log = {
            "changed_at": datetime.now(timezone.utc).isoformat(),
            "changed_by_id": user["id"],
            "changed_by_name": user["name"],
            "old_deadline": existing.get("delivery_deadline"),
            "new_deadline": updates["delivery_deadline"],
            "reason": deadline_change_reason
        }
        history = existing.get("deadline_change_history", [])
        history.append(change_log)
        updates["deadline_change_history"] = history
    
    # Set assigned_date when editor is assigned if not already set
    if updates.get("assigned_editor_id") and updates.get("assigned_editor_id") != "":
        if not existing.get("assigned_date") and not updates.get("assigned_date"):
            updates["assigned_date"] = today
        if not existing.get("start_date"):
            updates["start_date"] = today
    
    result = await db.video_tasks.update_one({"id": task_id}, {"$set": updates})
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Task not found")
    updated = await db.video_tasks.find_one({"id": task_id}, {"_id": 0})
    return updated

@api_router.delete("/video-tasks/{task_id}")
async def delete_video_task(task_id: str, user: dict = Depends(require_roles(["admin", "crm_manager"]))):
    result = await db.video_tasks.delete_one({"id": task_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Task not found")
    return {"message": "Task deleted"}

# ============== ALBUM ROUTES ==============

@api_router.get("/albums")
async def get_albums(user: dict = Depends(get_current_user)):
    query = {}
    if user["role"] == "album_designer":
        query["assigned_designer_id"] = user["id"]
    
    albums = await db.albums.find(query, {"_id": 0}).to_list(1000)
    
    # Batch fetch clients to avoid N+1 queries
    if albums:
        client_ids = list(set(album["client_id"] for album in albums))
        clients = await db.clients.find({"id": {"$in": client_ids}}, {"_id": 0, "id": 1, "name": 1, "wedding_date": 1}).to_list(1000)
        client_map = {c["id"]: c for c in clients}
        
        for album in albums:
            client = client_map.get(album["client_id"])
            album["client_name"] = client.get("name") if client else "Unknown"
            album["wedding_date"] = client.get("wedding_date") if client else None
    return albums

@api_router.post("/albums")
async def create_album(album_data: AlbumCreate, user: dict = Depends(require_roles(["admin", "crm_manager"]))):
    client = await db.clients.find_one({"id": album_data.client_id})
    if not client:
        raise HTTPException(status_code=404, detail="Client not found")
    
    album = Album(**album_data.model_dump())
    
    # Set default deadline to 10 days from assigned_date or today
    base_date = datetime.strptime(album.assigned_date, "%Y-%m-%d") if album.assigned_date else datetime.now(timezone.utc)
    if not album.delivery_deadline:
        album.delivery_deadline = (base_date + timedelta(days=10)).strftime("%Y-%m-%d")
    
    # Set assigned_date to today if designer is assigned but date not provided
    if album_data.assigned_designer_id and not album.assigned_date:
        album.assigned_date = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    
    album_dict = album.model_dump()
    album_dict["created_at"] = album_dict["created_at"].isoformat()
    album_dict["deadline_change_history"] = []
    insert_dict = {**album_dict}
    await db.albums.insert_one(insert_dict)
    return album_dict

@api_router.put("/albums/{album_id}")
async def update_album(album_id: str, updates: dict, user: dict = Depends(get_current_user)):
    # Get existing album
    existing = await db.albums.find_one({"id": album_id})
    if not existing:
        raise HTTPException(status_code=404, detail="Album not found")
    
    # Album designers can only update status of their albums
    if user["role"] == "album_designer":
        if existing.get("assigned_designer_id") != user["id"]:
            raise HTTPException(status_code=403, detail="Not authorized")
        allowed_updates = {}
        if "status" in updates:
            allowed_updates["status"] = updates["status"]
        updates = allowed_updates
    
    updates.pop("id", None)
    old_status = existing.get("status")
    new_status = updates.get("status")
    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    
    # Validate status transition
    if new_status and new_status != old_status:
        if new_status not in ALBUM_STATUSES:
            raise HTTPException(status_code=400, detail=f"Invalid status. Must be one of: {ALBUM_STATUSES}")
        
        # SLA Logic
        # Start SLA when moving to in_progress
        if new_status == "in_progress" and not existing.get("sla_start_date"):
            updates["sla_start_date"] = today
        
        # SLA PAUSED when awaiting client feedback
        if new_status == "awaiting_client_feedback":
            if not existing.get("sla_paused_at"):
                updates["sla_paused_at"] = today
        
        # SLA RESUMES when changes_in_progress
        if new_status == "changes_in_progress" and existing.get("sla_paused_at"):
            paused_at = existing.get("sla_paused_at")
            if paused_at:
                paused_days = (datetime.strptime(today, "%Y-%m-%d") - datetime.strptime(paused_at, "%Y-%m-%d")).days
                total_paused = existing.get("sla_total_paused_days", 0) + paused_days
                updates["sla_total_paused_days"] = total_paused
            updates["sla_paused_at"] = None
            updates["revision_count"] = existing.get("revision_count", 0) + 1
        
        # Set completed_date when delivered
        if new_status == "delivered":
            updates["completed_date"] = today
    
    # Handle deadline change - require reason
    if "delivery_deadline" in updates and updates["delivery_deadline"] != existing.get("delivery_deadline"):
        deadline_change_reason = updates.pop("deadline_change_reason", None)
        if not deadline_change_reason:
            raise HTTPException(status_code=400, detail="Reason is required when changing deadline")
        
        change_log = {
            "changed_at": datetime.now(timezone.utc).isoformat(),
            "changed_by_id": user["id"],
            "changed_by_name": user["name"],
            "old_deadline": existing.get("delivery_deadline"),
            "new_deadline": updates["delivery_deadline"],
            "reason": deadline_change_reason
        }
        history = existing.get("deadline_change_history", [])
        history.append(change_log)
        updates["deadline_change_history"] = history
    
    # Set assigned_date when designer is assigned if not already set
    if updates.get("assigned_designer_id") and updates.get("assigned_designer_id") != "":
        if not existing.get("assigned_date") and not updates.get("assigned_date"):
            updates["assigned_date"] = today
    
    result = await db.albums.update_one({"id": album_id}, {"$set": updates})
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Album not found")
    updated = await db.albums.find_one({"id": album_id}, {"_id": 0})
    return updated

@api_router.delete("/albums/{album_id}")
async def delete_album(album_id: str, user: dict = Depends(require_roles(["admin", "crm_manager"]))):
    result = await db.albums.delete_one({"id": album_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Album not found")
    return {"message": "Album deleted"}

# ============== HDD ROUTES ==============

@api_router.get("/hdd-records")
async def get_hdd_records(user: dict = Depends(get_current_user)):
    records = await db.hdd_records.find({}, {"_id": 0}).to_list(1000)
    
    # Batch fetch clients to avoid N+1 queries
    if records:
        client_ids = list(set(record["client_id"] for record in records))
        clients = await db.clients.find({"id": {"$in": client_ids}}, {"_id": 0, "id": 1, "name": 1, "wedding_date": 1}).to_list(1000)
        client_map = {c["id"]: c for c in clients}
        
        for record in records:
            client = client_map.get(record["client_id"])
            record["client_name"] = client.get("name") if client else "Unknown"
            record["wedding_date"] = client.get("wedding_date") if client else None
    return records

@api_router.put("/hdd-records/{record_id}")
async def update_hdd_record(record_id: str, updates: dict, user: dict = Depends(require_roles(["admin", "crm_manager", "accounts"]))):
    updates.pop("id", None)
    
    if updates.get("hdd_returned") and not updates.get("date_returned"):
        updates["date_returned"] = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    
    result = await db.hdd_records.update_one({"id": record_id}, {"$set": updates})
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Record not found")
    updated = await db.hdd_records.find_one({"id": record_id}, {"_id": 0})
    return updated

@api_router.post("/hdd-records/{record_id}/confirm-purge")
async def confirm_data_purge(record_id: str, user: dict = Depends(require_roles(["admin"]))):
    result = await db.hdd_records.update_one(
        {"id": record_id},
        {"$set": {"data_purged": True, "purge_confirmed_by": user["name"]}}
    )
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Record not found")
    return {"message": "Data purge confirmed"}

# ============== NOTIFICATIONS ==============

@api_router.get("/notifications")
async def get_notifications(user: dict = Depends(get_current_user)):
    notifications = await db.notifications.find({}, {"_id": 0}).sort("created_at", -1).to_list(100)
    return notifications

@api_router.put("/notifications/{notification_id}/read")
async def mark_notification_read(notification_id: str, user: dict = Depends(get_current_user)):
    result = await db.notifications.update_one({"id": notification_id}, {"$set": {"is_read": True}})
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Notification not found")
    return {"message": "Marked as read"}

@api_router.post("/notifications/mark-all-read")
async def mark_all_notifications_read(user: dict = Depends(get_current_user)):
    await db.notifications.update_many({}, {"$set": {"is_read": True}})
    return {"message": "All marked as read"}

# ============== DASHBOARD & REPORTS ==============

@api_router.get("/dashboard/stats")
async def get_dashboard_stats(user: dict = Depends(get_current_user)):
    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    
    # Client stats
    total_clients = await db.clients.count_documents({})
    active_clients = await db.clients.count_documents({"status": {"$in": ["shoot_completed", "post_production", "partially_delivered"]}})
    
    # Photo task stats
    photo_tasks = await db.photo_tasks.find({}, {"_id": 0}).to_list(1000)
    photo_pending = sum(1 for t in photo_tasks if t["status"] != "completed")
    photo_overdue = sum(1 for t in photo_tasks if t["status"] != "completed" and t.get("delivery_deadline") and t["delivery_deadline"] < today)
    
    # Video task stats
    video_tasks = await db.video_tasks.find({}, {"_id": 0}).to_list(1000)
    video_pending = sum(1 for t in video_tasks if t["status"] != "completed")
    video_overdue = sum(1 for t in video_tasks if t["status"] != "completed" and t.get("delivery_deadline") and t["delivery_deadline"] < today)
    
    # Album stats - "delivered" means complete for albums
    albums = await db.albums.find({}, {"_id": 0}).to_list(1000)
    albums_pending = sum(1 for a in albums if a["status"] != "delivered")
    
    # HDD stats
    hdd_records = await db.hdd_records.find({}, {"_id": 0}).to_list(1000)
    hdd_pending_return = sum(1 for r in hdd_records if r.get("hdd_provided") and not r.get("hdd_returned"))
    
    # Upcoming deletions (within 30 days)
    thirty_days = (datetime.now(timezone.utc) + timedelta(days=30)).strftime("%Y-%m-%d")
    upcoming_deletions = sum(1 for r in hdd_records if r.get("data_deletion_date") and r["data_deletion_date"] <= thirty_days and not r.get("data_purged"))
    
    return {
        "total_clients": total_clients,
        "active_clients": active_clients,
        "photo_pending": photo_pending,
        "photo_overdue": photo_overdue,
        "video_pending": video_pending,
        "video_overdue": video_overdue,
        "albums_pending": albums_pending,
        "hdd_pending_return": hdd_pending_return,
        "upcoming_deletions": upcoming_deletions
    }

@api_router.get("/dashboard/overview")
async def get_dashboard_overview(user: dict = Depends(get_current_user)):
    """Get comprehensive overview for main dashboard table"""
    clients = await db.clients.find({}, {"_id": 0}).to_list(1000)
    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    
    if not clients:
        return []
    
    # Batch fetch all related data to avoid N+1 queries
    client_ids = [c["id"] for c in clients]
    all_photo_tasks = await db.photo_tasks.find({"client_id": {"$in": client_ids}}, {"_id": 0}).to_list(10000)
    all_video_tasks = await db.video_tasks.find({"client_id": {"$in": client_ids}}, {"_id": 0}).to_list(10000)
    all_albums = await db.albums.find({"client_id": {"$in": client_ids}}, {"_id": 0}).to_list(10000)
    all_hdd_records = await db.hdd_records.find({"client_id": {"$in": client_ids}}, {"_id": 0}).to_list(10000)
    
    # Group by client_id
    from collections import defaultdict
    photo_tasks_by_client = defaultdict(list)
    for task in all_photo_tasks:
        photo_tasks_by_client[task["client_id"]].append(task)
    
    video_tasks_by_client = defaultdict(list)
    for task in all_video_tasks:
        video_tasks_by_client[task["client_id"]].append(task)
    
    albums_by_client = defaultdict(list)
    for album in all_albums:
        albums_by_client[album["client_id"]].append(album)
    
    hdd_by_client = {r["client_id"]: r for r in all_hdd_records}
    
    overview = []
    for client in clients:
        client_id = client["id"]
        
        # Get photo tasks
        photo_tasks = photo_tasks_by_client.get(client_id, [])
        photo_status = "N/A"
        photo_sla = "green"
        if photo_tasks:
            incomplete = [t for t in photo_tasks if t["status"] != "completed"]
            if incomplete:
                photo_status = incomplete[0]["status"]
                deadline = incomplete[0].get("delivery_deadline")
                if deadline:
                    if deadline < today:
                        photo_sla = "red"
                    elif (datetime.strptime(deadline, "%Y-%m-%d") - datetime.strptime(today, "%Y-%m-%d")).days <= 5:
                        photo_sla = "yellow"
            else:
                photo_status = "completed"
        
        # Get video tasks
        video_tasks = video_tasks_by_client.get(client_id, [])
        video_status = "N/A"
        video_sla = "green"
        if video_tasks:
            incomplete = [t for t in video_tasks if t["status"] != "completed"]
            if incomplete:
                video_status = incomplete[0]["status"]
                deadline = incomplete[0].get("delivery_deadline")
                if deadline:
                    if deadline < today:
                        video_sla = "red"
                    elif (datetime.strptime(deadline, "%Y-%m-%d") - datetime.strptime(today, "%Y-%m-%d")).days <= 5:
                        video_sla = "yellow"
            else:
                video_status = "completed"
        
        # Get albums
        albums = albums_by_client.get(client_id, [])
        album_status = "N/A"
        if albums:
            incomplete = [a for a in albums if a["status"] != "delivered"]
            album_status = incomplete[0]["status"] if incomplete else "delivered"
        
        # Get HDD record
        hdd = hdd_by_client.get(client_id)
        hdd_delivered = hdd.get("hdd_returned") if hdd else False
        
        # Calculate overall SLA
        overall_sla = "green"
        if photo_sla == "red" or video_sla == "red":
            overall_sla = "red"
        elif photo_sla == "yellow" or video_sla == "yellow":
            overall_sla = "yellow"
        
        # Count pending deliverables based on what client ACTUALLY ordered
        deliverables = client.get("deliverables", {})
        pending_deliverables = []
        
        # Check photo deliverables - pending if client ordered AND (no tasks OR tasks not completed)
        if deliverables.get("candid_photos"):
            if not photo_tasks or photo_status != "completed":
                pending_deliverables.append("Photos")
        
        # Check video deliverables - pending if client ordered AND (no tasks OR tasks not completed)  
        if deliverables.get("candid_film"):
            if not video_tasks or video_status != "completed":
                pending_deliverables.append("Video")
        
        # Check reels deliverables - for now treat same as video
        if deliverables.get("reels"):
            # Reels are part of video tasks, but track separately if needed
            if not video_tasks or video_status != "completed":
                if "Reels" not in pending_deliverables and "Video" not in pending_deliverables:
                    pending_deliverables.append("Reels")
        
        # Check album deliverables - pending if client ordered AND (no albums OR albums not delivered)
        if deliverables.get("albums"):
            if not albums or album_status != "delivered":
                pending_deliverables.append("Album")
        
        # Check if project is fully complete
        # All deliverables must be done AND HDD returned
        project_complete = True
        
        # Check photo deliverables
        if deliverables.get("candid_photos"):
            if not photo_tasks or photo_status != "completed":
                project_complete = False
        
        # Check video deliverables  
        if deliverables.get("candid_film") or deliverables.get("reels"):
            if not video_tasks or video_status != "completed":
                project_complete = False
        
        # Check album deliverables
        if deliverables.get("albums"):
            if not albums or album_status != "delivered":
                project_complete = False
        
        # Check HDD returned (only if there's an HDD record)
        if hdd and not hdd.get("hdd_returned", False):
            project_complete = False
        
        overview.append({
            "client_id": client_id,
            "client_name": client["name"],
            "wedding_date": client["wedding_date"],
            "status": client["status"],
            "deliverables_pending": pending_deliverables,
            "photo_status": photo_status,
            "photo_sla": photo_sla,
            "video_status": video_status,
            "video_sla": video_sla,
            "album_status": album_status,
            "hdd_delivered": hdd_delivered,
            "overall_sla": overall_sla,
            "project_complete": project_complete
        })
    
    return overview

@api_router.get("/reports/editor-productivity")
async def get_editor_productivity(user: dict = Depends(require_roles(["admin", "crm_manager"]))):
    """Get editor productivity stats"""
    editors = await db.users.find(
        {"role": {"$in": ["photo_editor", "video_editor", "album_designer"]}},
        {"_id": 0}
    ).to_list(100)
    
    productivity = []
    for editor in editors:
        editor_id = editor["id"]
        
        if editor["role"] == "photo_editor":
            tasks = await db.photo_tasks.find({"assigned_editor_id": editor_id}, {"_id": 0}).to_list(1000)
            completed = sum(1 for t in tasks if t["status"] == "completed")
            in_progress = sum(1 for t in tasks if t["status"] != "completed")
        elif editor["role"] == "video_editor":
            tasks = await db.video_tasks.find({"assigned_editor_id": editor_id}, {"_id": 0}).to_list(1000)
            completed = sum(1 for t in tasks if t["status"] == "completed")
            in_progress = sum(1 for t in tasks if t["status"] != "completed")
        else:
            tasks = await db.albums.find({"assigned_designer_id": editor_id}, {"_id": 0}).to_list(1000)
            completed = sum(1 for t in tasks if t["status"] == "completed")
            in_progress = sum(1 for t in tasks if t["status"] != "completed")
        
        productivity.append({
            "editor_id": editor_id,
            "editor_name": editor["name"],
            "role": editor["role"],
            "total_assigned": len(tasks),
            "completed": completed,
            "in_progress": in_progress
        })
    
    return productivity

@api_router.get("/reports/sla-summary")
async def get_sla_summary(user: dict = Depends(require_roles(["admin", "crm_manager"]))):
    """Get SLA breach summary"""
    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    
    # Photo SLA
    photo_tasks = await db.photo_tasks.find({"status": {"$ne": "completed"}}, {"_id": 0}).to_list(1000)
    photo_overdue = sum(1 for t in photo_tasks if t.get("delivery_deadline") and t["delivery_deadline"] < today)
    photo_warning = sum(1 for t in photo_tasks if t.get("delivery_deadline") and t["delivery_deadline"] >= today and (datetime.strptime(t["delivery_deadline"], "%Y-%m-%d") - datetime.strptime(today, "%Y-%m-%d")).days <= 5)
    photo_on_track = len(photo_tasks) - photo_overdue - photo_warning
    
    # Video SLA
    video_tasks = await db.video_tasks.find({"status": {"$ne": "completed"}}, {"_id": 0}).to_list(1000)
    video_overdue = sum(1 for t in video_tasks if t.get("delivery_deadline") and t["delivery_deadline"] < today)
    video_warning = sum(1 for t in video_tasks if t.get("delivery_deadline") and t["delivery_deadline"] >= today and (datetime.strptime(t["delivery_deadline"], "%Y-%m-%d") - datetime.strptime(today, "%Y-%m-%d")).days <= 5)
    video_on_track = len(video_tasks) - video_overdue - video_warning
    
    return {
        "photo": {
            "total": len(photo_tasks),
            "on_track": photo_on_track,
            "warning": photo_warning,
            "overdue": photo_overdue
        },
        "video": {
            "total": len(video_tasks),
            "on_track": video_on_track,
            "warning": video_warning,
            "overdue": video_overdue
        }
    }

# ============== SEED DATA ==============

@api_router.post("/seed")
async def seed_data():
    """Seed initial admin user"""
    existing = await db.users.find_one({"email": "admin@lightbucket.com"})
    if existing:
        return {"message": "Admin already exists"}
    
    admin = User(
        email="admin@lightbucket.com",
        name="Admin User",
        role="admin"
    )
    admin_dict = admin.model_dump()
    admin_dict["password_hash"] = hash_password("admin123")
    admin_dict["created_at"] = admin_dict["created_at"].isoformat()
    
    insert_dict = {**admin_dict}
    await db.users.insert_one(insert_dict)
    return {"message": "Admin user created", "email": "admin@lightbucket.com", "password": "admin123"}

# Include the router in the main app
app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()
