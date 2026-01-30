from fastapi import FastAPI, APIRouter, HTTPException, Depends, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
from pathlib import Path
from pydantic import BaseModel, Field, EmailStr
from typing import List, Optional
import uuid
from datetime import datetime, timezone, timedelta
import jwt
from passlib.context import CryptContext

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# MongoDB connection
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

# JWT Config
SECRET_KEY = os.environ.get('JWT_SECRET', 'lightbucket-secret-key-change-in-production')
ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_HOURS = 24

# Password hashing
pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")
security = HTTPBearer()

app = FastAPI(title="Lightbucket Productions API")
api_router = APIRouter(prefix="/api")

# ==================== MODELS ====================

class UserBase(BaseModel):
    username: str  # For sales agents
    email: Optional[EmailStr] = None  # Optional, mainly for admin
    name: str
    role: str = "sales_agent"  # admin, sales_agent

class UserCreate(UserBase):
    password: str
    commission_type: Optional[str] = None  # percentage, none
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
    username: str  # Login with username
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

class ClientCreate(BaseModel):
    customer_name: str
    event_date: str
    events: str
    location: str
    email: EmailStr
    phone: str
    quoted_amount: float
    gst_applicable_amount: float
    lead_source: str
    status: str = "Potential"
    lost_reason: Optional[str] = None

class ClientResponse(BaseModel):
    id: str
    customer_name: str
    event_date: str
    events: str
    location: str
    email: str
    phone: str
    quoted_amount: float
    gst_applicable_amount: float
    gst_amount: float
    final_costing_with_gst: float
    total_project_value: float
    total_payments: float
    balance_amount: float
    net_receivable: float
    sales_agent_id: str
    sales_agent_name: str
    lead_source: str
    status: str
    lost_reason: Optional[str]
    created_at: datetime
    updated_at: datetime

class ClientUpdate(BaseModel):
    customer_name: Optional[str] = None
    event_date: Optional[str] = None
    events: Optional[str] = None
    location: Optional[str] = None
    email: Optional[EmailStr] = None
    phone: Optional[str] = None
    quoted_amount: Optional[float] = None
    gst_applicable_amount: Optional[float] = None
    lead_source: Optional[str] = None
    status: Optional[str] = None
    lost_reason: Optional[str] = None

class CRMImport(BaseModel):
    customer_name: str
    email: str
    phone: str
    event_date: str
    location: str
    events: str
    total_project_value: float
    sales_agent: str
    status: str = "Closed"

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
    # Try to find user by username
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
        username=current_user.get("username", current_user.get("email", "unknown")),  # Fallback for old users
        email=current_user.get("email"),
        name=current_user["name"],
        role=current_user["role"],
        commission_type=current_user.get("commission_type"),
        commission_percentage=current_user.get("commission_percentage"),
        created_at=datetime.fromisoformat(current_user["created_at"]) if isinstance(current_user["created_at"], str) else current_user["created_at"]
    )

# ==================== USER ENDPOINTS (Admin Only) ====================

@api_router.post("/users", response_model=UserResponse)
async def create_user(user: UserCreate, admin: dict = Depends(require_admin)):
    # Check if username already exists
    existing = await db.users.find_one({"username": user.username})
    if existing:
        raise HTTPException(status_code=400, detail="Username already exists")
    
    # Validate commission settings for sales agents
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
    # Both admin and sales agent can get users list (for dropdown purposes)
    users = await db.users.find({}, {"_id": 0, "password": 0}).to_list(1000)
    return [UserResponse(
        id=u["id"],
        username=u.get("username", u.get("email", "unknown")),  # Fallback for old users
        email=u.get("email"),
        name=u["name"],
        role=u["role"],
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
    
    # Validate commission settings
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

# ==================== CLIENT ENDPOINTS ====================

GST_RATE = 0.18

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
        "total_payments": round(total_payments, 2),
        "balance_amount": round(max(0, balance_amount), 2),
        "net_receivable": round(max(0, net_receivable), 2)
    }

# Sales Agent Only - Create Client
@api_router.post("/clients", response_model=ClientResponse)
async def create_client(client: ClientCreate, current_user: dict = Depends(require_sales_agent)):
    client_id = str(uuid.uuid4())
    now = datetime.now(timezone.utc).isoformat()
    
    # Sales agent creates client for themselves
    agent_id = current_user["id"]
    agent_name = current_user["name"]
    
    totals = await calculate_client_totals(client_id, client.quoted_amount, client.gst_applicable_amount)
    
    client_doc = {
        "id": client_id,
        "customer_name": client.customer_name,
        "event_date": client.event_date,
        "events": client.events,
        "location": client.location,
        "email": client.email,
        "phone": client.phone,
        "quoted_amount": client.quoted_amount,
        "gst_applicable_amount": client.gst_applicable_amount,
        "sales_agent_id": agent_id,
        "sales_agent_name": agent_name,
        "lead_source": client.lead_source,
        "status": client.status,
        "lost_reason": client.lost_reason,
        "created_at": now,
        "updated_at": now,
        **totals
    }
    await db.clients.insert_one(client_doc)
    
    return ClientResponse(
        id=client_doc["id"],
        customer_name=client_doc["customer_name"],
        event_date=client_doc["event_date"],
        events=client_doc["events"],
        location=client_doc["location"],
        email=client_doc["email"],
        phone=client_doc["phone"],
        quoted_amount=client_doc["quoted_amount"],
        gst_applicable_amount=client_doc["gst_applicable_amount"],
        gst_amount=client_doc["gst_amount"],
        final_costing_with_gst=client_doc["final_costing_with_gst"],
        total_project_value=client_doc["total_project_value"],
        total_payments=client_doc["total_payments"],
        balance_amount=client_doc["balance_amount"],
        net_receivable=client_doc["net_receivable"],
        sales_agent_id=client_doc["sales_agent_id"],
        sales_agent_name=client_doc["sales_agent_name"],
        lead_source=client_doc["lead_source"],
        status=client_doc["status"],
        lost_reason=client_doc["lost_reason"],
        created_at=datetime.fromisoformat(now),
        updated_at=datetime.fromisoformat(now)
    )

@api_router.get("/clients", response_model=List[ClientResponse])
async def get_clients(status: Optional[str] = None, current_user: dict = Depends(get_current_user)):
    query = {}
    
    # Sales agents can only see their own clients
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
        
        result.append(ClientResponse(
            id=c["id"],
            customer_name=c["customer_name"],
            event_date=c["event_date"],
            events=c["events"],
            location=c["location"],
            email=c["email"],
            phone=c["phone"],
            quoted_amount=c["quoted_amount"],
            gst_applicable_amount=c["gst_applicable_amount"],
            gst_amount=c["gst_amount"],
            final_costing_with_gst=c["final_costing_with_gst"],
            total_project_value=c["total_project_value"],
            total_payments=c["total_payments"],
            balance_amount=c["balance_amount"],
            net_receivable=c["net_receivable"],
            sales_agent_id=c["sales_agent_id"],
            sales_agent_name=c["sales_agent_name"],
            lead_source=c["lead_source"],
            status=c["status"],
            lost_reason=c.get("lost_reason"),
            created_at=datetime.fromisoformat(c["created_at"]) if isinstance(c["created_at"], str) else c["created_at"],
            updated_at=datetime.fromisoformat(c["updated_at"]) if isinstance(c["updated_at"], str) else c["updated_at"]
        ))
    return result

@api_router.get("/clients/{client_id}", response_model=ClientResponse)
async def get_client(client_id: str, current_user: dict = Depends(get_current_user)):
    client = await db.clients.find_one({"id": client_id}, {"_id": 0})
    if not client:
        raise HTTPException(status_code=404, detail="Client not found")
    
    # Sales agents can only view their own clients
    if current_user["role"] == "sales_agent" and client["sales_agent_id"] != current_user["id"]:
        raise HTTPException(status_code=403, detail="Access denied")
    
    totals = await calculate_client_totals(client_id, client["quoted_amount"], client["gst_applicable_amount"])
    client.update(totals)
    await db.clients.update_one({"id": client_id}, {"$set": totals})
    
    return ClientResponse(
        id=client["id"],
        customer_name=client["customer_name"],
        event_date=client["event_date"],
        events=client["events"],
        location=client["location"],
        email=client["email"],
        phone=client["phone"],
        quoted_amount=client["quoted_amount"],
        gst_applicable_amount=client["gst_applicable_amount"],
        gst_amount=client["gst_amount"],
        final_costing_with_gst=client["final_costing_with_gst"],
        total_project_value=client["total_project_value"],
        total_payments=client["total_payments"],
        balance_amount=client["balance_amount"],
        net_receivable=client["net_receivable"],
        sales_agent_id=client["sales_agent_id"],
        sales_agent_name=client["sales_agent_name"],
        lead_source=client["lead_source"],
        status=client["status"],
        lost_reason=client.get("lost_reason"),
        created_at=datetime.fromisoformat(client["created_at"]) if isinstance(client["created_at"], str) else client["created_at"],
        updated_at=datetime.fromisoformat(client["updated_at"]) if isinstance(client["updated_at"], str) else client["updated_at"]
    )

# Sales Agent Only - Update Client
@api_router.put("/clients/{client_id}", response_model=ClientResponse)
async def update_client(client_id: str, update: ClientUpdate, current_user: dict = Depends(require_sales_agent)):
    client = await db.clients.find_one({"id": client_id}, {"_id": 0})
    if not client:
        raise HTTPException(status_code=404, detail="Client not found")
    
    # Sales agent can only update their own clients
    if client["sales_agent_id"] != current_user["id"]:
        raise HTTPException(status_code=403, detail="Access denied")
    
    update_data = {k: v for k, v in update.model_dump().items() if v is not None}
    update_data["updated_at"] = datetime.now(timezone.utc).isoformat()
    
    await db.clients.update_one({"id": client_id}, {"$set": update_data})
    
    updated = await db.clients.find_one({"id": client_id}, {"_id": 0})
    totals = await calculate_client_totals(client_id, updated["quoted_amount"], updated["gst_applicable_amount"])
    updated.update(totals)
    await db.clients.update_one({"id": client_id}, {"$set": totals})
    
    return ClientResponse(
        id=updated["id"],
        customer_name=updated["customer_name"],
        event_date=updated["event_date"],
        events=updated["events"],
        location=updated["location"],
        email=updated["email"],
        phone=updated["phone"],
        quoted_amount=updated["quoted_amount"],
        gst_applicable_amount=updated["gst_applicable_amount"],
        gst_amount=updated["gst_amount"],
        final_costing_with_gst=updated["final_costing_with_gst"],
        total_project_value=updated["total_project_value"],
        total_payments=updated["total_payments"],
        balance_amount=updated["balance_amount"],
        net_receivable=updated["net_receivable"],
        sales_agent_id=updated["sales_agent_id"],
        sales_agent_name=updated["sales_agent_name"],
        lead_source=updated["lead_source"],
        status=updated["status"],
        lost_reason=updated.get("lost_reason"),
        created_at=datetime.fromisoformat(updated["created_at"]) if isinstance(updated["created_at"], str) else updated["created_at"],
        updated_at=datetime.fromisoformat(updated["updated_at"]) if isinstance(updated["updated_at"], str) else updated["updated_at"]
    )

# ==================== PAYMENT ENDPOINTS (Sales Agent Only) ====================

@api_router.post("/payments", response_model=PaymentResponse)
async def create_payment(payment: PaymentCreate, current_user: dict = Depends(require_sales_agent)):
    client = await db.clients.find_one({"id": payment.client_id}, {"_id": 0})
    if not client:
        raise HTTPException(status_code=404, detail="Client not found")
    
    # Sales agent can only add payments to their own clients
    if client["sales_agent_id"] != current_user["id"]:
        raise HTTPException(status_code=403, detail="Access denied")
    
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
    
    # Sales agents can only view payments for their own clients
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

# ==================== ADD-ON ENDPOINTS (Sales Agent Only) ====================

@api_router.post("/addons", response_model=AddOnResponse)
async def create_addon(addon: AddOnCreate, current_user: dict = Depends(require_sales_agent)):
    client = await db.clients.find_one({"id": addon.client_id}, {"_id": 0})
    if not client:
        raise HTTPException(status_code=404, detail="Client not found")
    
    # Sales agent can only add add-ons to their own clients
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
    
    # Sales agents can only view addons for their own clients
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

# ==================== REPORTS ENDPOINTS (Admin Only) ====================

@api_router.get("/reports/summary")
async def get_reports_summary(current_user: dict = Depends(get_current_user)):
    # Sales agents get their own summary, admins get company-wide
    query = {}
    if current_user["role"] == "sales_agent":
        query["sales_agent_id"] = current_user["id"]
    
    clients = await db.clients.find(query, {"_id": 0}).to_list(1000)
    
    total_collection = 0
    total_gst_collected = 0
    total_outstanding = 0
    
    for c in clients:
        totals = await calculate_client_totals(c["id"], c["quoted_amount"], c["gst_applicable_amount"])
        total_collection += totals["total_payments"]
        total_gst_collected += c["gst_applicable_amount"] * GST_RATE
        total_outstanding += totals["balance_amount"]
    
    addons = await db.addons.find({}, {"_id": 0}).to_list(1000)
    if current_user["role"] == "sales_agent":
        client_ids = [c["id"] for c in clients]
        addons = [a for a in addons if a["client_id"] in client_ids]
    addon_gst = sum(a.get("gst_amount", 0) for a in addons)
    total_gst_collected += addon_gst
    
    net_revenue = total_collection - total_gst_collected
    
    return {
        "total_collection": round(total_collection, 2),
        "gst_collected": round(total_gst_collected, 2),
        "net_revenue": round(max(0, net_revenue), 2),
        "outstanding_balance": round(total_outstanding, 2),
        "total_clients": len(clients),
        "potential_clients": len([c for c in clients if c["status"] == "Potential"]),
        "closed_clients": len([c for c in clients if c["status"] == "Closed"]),
        "lost_clients": len([c for c in clients if c["status"] == "Lost"])
    }

@api_router.get("/reports/monthly-sales")
async def get_monthly_sales(admin: dict = Depends(require_admin)):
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
        
        # Calculate revenue (net of GST)
        gross_revenue = sum(c.get("quoted_amount", 0) for c in closed_clients)
        gst_collected = sum(c.get("gst_applicable_amount", 0) * GST_RATE for c in closed_clients)
        net_revenue = gross_revenue  # Pre-GST amount is already net
        
        # Calculate total payments received for closed clients
        total_received = 0
        for c in closed_clients:
            payments = await db.payments.find({"client_id": c["id"]}, {"_id": 0}).to_list(1000)
            total_received += sum(p.get("amount_received", 0) for p in payments)
        
        # Calculate commission on received amounts (net of GST)
        commission = 0
        if user.get("commission_type") == "percentage" and user.get("commission_percentage"):
            # Commission on net received (excluding GST portion)
            net_received = total_received - gst_collected
            commission = net_received * (user["commission_percentage"] / 100)
        
        # Calculate outstanding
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
    """Get commission summary for all agents - Admin only"""
    users = await db.users.find({"role": "sales_agent"}, {"_id": 0, "password": 0}).to_list(1000)
    clients = await db.clients.find({"status": "Closed"}, {"_id": 0}).to_list(1000)
    
    total_commission_liability = 0
    agent_commissions = []
    
    for user in users:
        if user.get("commission_type") != "percentage" or not user.get("commission_percentage"):
            agent_commissions.append({
                "agent_id": user["id"],
                "agent_name": user["name"],
                "commission_type": user.get("commission_type", "none"),
                "commission_percentage": None,
                "total_received": 0,
                "net_received": 0,
                "commission_earned": 0
            })
            continue
        
        agent_clients = [c for c in clients if c.get("sales_agent_id") == user["id"]]
        
        total_received = 0
        total_gst = 0
        for c in agent_clients:
            payments = await db.payments.find({"client_id": c["id"]}, {"_id": 0}).to_list(1000)
            total_received += sum(p.get("amount_received", 0) for p in payments)
            total_gst += c.get("gst_applicable_amount", 0) * GST_RATE
        
        net_received = total_received - total_gst
        commission = net_received * (user["commission_percentage"] / 100)
        total_commission_liability += commission
        
        agent_commissions.append({
            "agent_id": user["id"],
            "agent_name": user["name"],
            "commission_type": "percentage",
            "commission_percentage": user["commission_percentage"],
            "total_received": round(total_received, 2),
            "net_received": round(net_received, 2),
            "commission_earned": round(commission, 2)
        })
    
    return {
        "total_commission_liability": round(total_commission_liability, 2),
        "agent_commissions": agent_commissions
    }

# ==================== SALES AGENT PERSONAL SUMMARY ====================

@api_router.get("/reports/my-summary")
async def get_my_summary(current_user: dict = Depends(require_sales_agent)):
    """Sales agent's own summary - their clients only"""
    clients = await db.clients.find({"sales_agent_id": current_user["id"]}, {"_id": 0}).to_list(1000)
    
    total_collection = 0
    total_outstanding = 0
    
    for c in clients:
        totals = await calculate_client_totals(c["id"], c["quoted_amount"], c["gst_applicable_amount"])
        total_collection += totals["total_payments"]
        total_outstanding += totals["balance_amount"]
    
    closed_clients = [c for c in clients if c["status"] == "Closed"]
    revenue = sum(c.get("quoted_amount", 0) for c in closed_clients)
    
    return {
        "total_clients": len(clients),
        "potential_clients": len([c for c in clients if c["status"] == "Potential"]),
        "closed_clients": len(closed_clients),
        "lost_clients": len([c for c in clients if c["status"] == "Lost"]),
        "total_collection": round(total_collection, 2),
        "outstanding_balance": round(total_outstanding, 2),
        "revenue": round(revenue, 2)
    }

# ==================== CRM INTEGRATION ENDPOINTS ====================

@api_router.post("/clients/import")
async def import_client_crm(data: CRMImport, current_user: dict = Depends(require_sales_agent)):
    """Import client from external CRM - Sales Agent only"""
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
        "total_payments": 0,
        "balance_amount": data.total_project_value + (gst_applicable * GST_RATE),
        "net_receivable": data.total_project_value,
        "sales_agent_id": current_user["id"],
        "sales_agent_name": current_user["name"],
        "lead_source": "CRM Import",
        "status": data.status,
        "lost_reason": None,
        "created_at": now,
        "updated_at": now
    }
    await db.clients.insert_one(client_doc)
    
    return {"message": "Client imported successfully", "client_id": client_id}

@api_router.get("/clients/export/{client_id}")
async def export_client_crm(client_id: str, current_user: dict = Depends(get_current_user)):
    """Export client data for CRM integration"""
    client = await db.clients.find_one({"id": client_id}, {"_id": 0})
    if not client:
        raise HTTPException(status_code=404, detail="Client not found")
    
    # Sales agents can only export their own clients
    if current_user["role"] == "sales_agent" and client["sales_agent_id"] != current_user["id"]:
        raise HTTPException(status_code=403, detail="Access denied")
    
    return {
        "customer_name": client["customer_name"],
        "email": client["email"],
        "phone": client["phone"],
        "event_date": client["event_date"],
        "location": client["location"],
        "events": client["events"],
        "total_project_value": client["total_project_value"],
        "sales_agent": client["sales_agent_name"],
        "status": client["status"]
    }

# ==================== SEED DATA ====================

@api_router.post("/seed")
async def seed_data():
    """Create initial admin user if not exists"""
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
    return {"message": "Lightbucket Productions API", "version": "1.0.0"}

@api_router.get("/health")
async def health():
    return {"status": "healthy"}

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
