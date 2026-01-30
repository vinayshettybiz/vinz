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
    email: EmailStr
    name: str
    role: str = "sales_agent"  # admin, sales_agent

class UserCreate(UserBase):
    password: str

class UserResponse(UserBase):
    id: str
    created_at: datetime

class UserLogin(BaseModel):
    email: EmailStr
    password: str

class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserResponse

class PaymentCreate(BaseModel):
    client_id: str
    payment_stage: str  # Advance, 2nd Payment, Final Payment
    amount_received: float
    mode_of_payment: str  # Cash, UPI, Bank Transfer, Card
    account_received_in: str  # HDFC, ICICI, Cash
    date_received: str

class PaymentResponse(PaymentCreate):
    id: str
    created_at: datetime

class AddOnCreate(BaseModel):
    client_id: str
    addon_type: str  # Drone, Extra Photographer, Album Upgrade
    cost: float
    gst_applicable: bool = False
    added_date: str

class AddOnResponse(AddOnCreate):
    id: str
    gst_amount: float
    total_cost: float
    created_at: datetime

class ClientCreate(BaseModel):
    customer_name: str
    event_date: str
    events: str  # Engagement, Wedding, Reception
    location: str
    email: EmailStr
    phone: str
    quoted_amount: float  # Pre-GST
    gst_applicable_amount: float
    sales_agent_id: str
    lead_source: str  # WedMeGood, Instagram, Referral, Direct Call, Website, Other
    status: str = "Potential"  # Potential, Closed, Lost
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
    sales_agent_id: Optional[str] = None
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

# ==================== AUTH ENDPOINTS ====================

@api_router.post("/auth/login", response_model=TokenResponse)
async def login(credentials: UserLogin):
    user = await db.users.find_one({"email": credentials.email}, {"_id": 0})
    if not user or not verify_password(credentials.password, user["password"]):
        raise HTTPException(status_code=401, detail="Invalid email or password")
    
    access_token = create_access_token({"sub": user["id"], "role": user["role"]})
    user_response = UserResponse(
        id=user["id"],
        email=user["email"],
        name=user["name"],
        role=user["role"],
        created_at=datetime.fromisoformat(user["created_at"]) if isinstance(user["created_at"], str) else user["created_at"]
    )
    return TokenResponse(access_token=access_token, user=user_response)

@api_router.get("/auth/me", response_model=UserResponse)
async def get_me(current_user: dict = Depends(get_current_user)):
    return UserResponse(
        id=current_user["id"],
        email=current_user["email"],
        name=current_user["name"],
        role=current_user["role"],
        created_at=datetime.fromisoformat(current_user["created_at"]) if isinstance(current_user["created_at"], str) else current_user["created_at"]
    )

# ==================== USER ENDPOINTS ====================

@api_router.post("/users", response_model=UserResponse)
async def create_user(user: UserCreate, admin: dict = Depends(require_admin)):
    existing = await db.users.find_one({"email": user.email})
    if existing:
        raise HTTPException(status_code=400, detail="Email already registered")
    
    user_id = str(uuid.uuid4())
    now = datetime.now(timezone.utc).isoformat()
    user_doc = {
        "id": user_id,
        "email": user.email,
        "name": user.name,
        "role": user.role,
        "password": hash_password(user.password),
        "created_at": now
    }
    await db.users.insert_one(user_doc)
    return UserResponse(id=user_id, email=user.email, name=user.name, role=user.role, created_at=datetime.fromisoformat(now))

@api_router.get("/users", response_model=List[UserResponse])
async def get_users(current_user: dict = Depends(get_current_user)):
    users = await db.users.find({}, {"_id": 0, "password": 0}).to_list(1000)
    return [UserResponse(
        id=u["id"],
        email=u["email"],
        name=u["name"],
        role=u["role"],
        created_at=datetime.fromisoformat(u["created_at"]) if isinstance(u["created_at"], str) else u["created_at"]
    ) for u in users]

@api_router.delete("/users/{user_id}")
async def delete_user(user_id: str, admin: dict = Depends(require_admin)):
    result = await db.users.delete_one({"id": user_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="User not found")
    return {"message": "User deleted"}

# ==================== CLIENT ENDPOINTS ====================

GST_RATE = 0.18

async def calculate_client_totals(client_id: str, quoted_amount: float, gst_applicable_amount: float):
    # Calculate GST
    gst_amount = gst_applicable_amount * GST_RATE
    final_costing_with_gst = gst_applicable_amount + gst_amount
    
    # Get add-ons
    addons = await db.addons.find({"client_id": client_id}, {"_id": 0}).to_list(1000)
    addons_total = sum(a.get("cost", 0) for a in addons)
    addons_gst = sum(a.get("gst_amount", 0) for a in addons)
    
    # Total project value (pre-GST)
    total_project_value = quoted_amount + addons_total
    
    # Get payments
    payments = await db.payments.find({"client_id": client_id}, {"_id": 0}).to_list(1000)
    total_payments = sum(p.get("amount_received", 0) for p in payments)
    
    # Balance = Total Project Value + All GST - Payments
    total_gst = gst_amount + addons_gst
    balance_amount = total_project_value + total_gst - total_payments
    
    # Net receivable (company revenue) = Total Project Value - Payments (excl GST)
    net_receivable = total_project_value - (total_payments - total_gst)
    
    return {
        "gst_amount": round(gst_amount, 2),
        "final_costing_with_gst": round(final_costing_with_gst, 2),
        "total_project_value": round(total_project_value, 2),
        "total_payments": round(total_payments, 2),
        "balance_amount": round(max(0, balance_amount), 2),
        "net_receivable": round(max(0, net_receivable), 2)
    }

@api_router.post("/clients", response_model=ClientResponse)
async def create_client(client: ClientCreate, current_user: dict = Depends(get_current_user)):
    client_id = str(uuid.uuid4())
    now = datetime.now(timezone.utc).isoformat()
    
    # Get sales agent name
    agent = await db.users.find_one({"id": client.sales_agent_id}, {"_id": 0})
    agent_name = agent["name"] if agent else "Unknown"
    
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
        "sales_agent_id": client.sales_agent_id,
        "sales_agent_name": agent_name,
        "lead_source": client.lead_source,
        "status": client.status,
        "lost_reason": client.lost_reason,
        "created_at": now,
        "updated_at": now,
        **totals
    }
    await db.clients.insert_one(client_doc)
    
    # Convert datetime fields for response
    client_doc["created_at"] = datetime.fromisoformat(now)
    client_doc["updated_at"] = datetime.fromisoformat(now)
    
    return ClientResponse(**{k: v for k, v in client_doc.items() if k != "_id"})

@api_router.get("/clients", response_model=List[ClientResponse])
async def get_clients(status: Optional[str] = None, current_user: dict = Depends(get_current_user)):
    query = {}
    if status:
        query["status"] = status
    
    clients = await db.clients.find(query, {"_id": 0}).to_list(1000)
    result = []
    for c in clients:
        # Recalculate totals
        totals = await calculate_client_totals(c["id"], c["quoted_amount"], c["gst_applicable_amount"])
        c.update(totals)
        await db.clients.update_one({"id": c["id"]}, {"$set": totals})
        
        # Convert datetime fields
        c["created_at"] = datetime.fromisoformat(c["created_at"]) if isinstance(c["created_at"], str) else c["created_at"]
        c["updated_at"] = datetime.fromisoformat(c["updated_at"]) if isinstance(c["updated_at"], str) else c["updated_at"]
        
        result.append(ClientResponse(**c))
    return result

@api_router.get("/clients/{client_id}", response_model=ClientResponse)
async def get_client(client_id: str, current_user: dict = Depends(get_current_user)):
    client = await db.clients.find_one({"id": client_id}, {"_id": 0})
    if not client:
        raise HTTPException(status_code=404, detail="Client not found")
    
    totals = await calculate_client_totals(client_id, client["quoted_amount"], client["gst_applicable_amount"])
    client.update(totals)
    await db.clients.update_one({"id": client_id}, {"$set": totals})
    
    # Convert datetime fields
    client["created_at"] = datetime.fromisoformat(client["created_at"]) if isinstance(client["created_at"], str) else client["created_at"]
    client["updated_at"] = datetime.fromisoformat(client["updated_at"]) if isinstance(client["updated_at"], str) else client["updated_at"]
    
    return ClientResponse(**client)

@api_router.put("/clients/{client_id}", response_model=ClientResponse)
async def update_client(client_id: str, update: ClientUpdate, current_user: dict = Depends(get_current_user)):
    client = await db.clients.find_one({"id": client_id}, {"_id": 0})
    if not client:
        raise HTTPException(status_code=404, detail="Client not found")
    
    update_data = {k: v for k, v in update.model_dump().items() if v is not None}
    
    if "sales_agent_id" in update_data:
        agent = await db.users.find_one({"id": update_data["sales_agent_id"]}, {"_id": 0})
        update_data["sales_agent_name"] = agent["name"] if agent else "Unknown"
    
    update_data["updated_at"] = datetime.now(timezone.utc).isoformat()
    
    await db.clients.update_one({"id": client_id}, {"$set": update_data})
    
    # Fetch updated client
    updated = await db.clients.find_one({"id": client_id}, {"_id": 0})
    totals = await calculate_client_totals(client_id, updated["quoted_amount"], updated["gst_applicable_amount"])
    updated.update(totals)
    await db.clients.update_one({"id": client_id}, {"$set": totals})
    
    # Convert datetime fields
    updated["created_at"] = datetime.fromisoformat(updated["created_at"]) if isinstance(updated["created_at"], str) else updated["created_at"]
    updated["updated_at"] = datetime.fromisoformat(updated["updated_at"]) if isinstance(updated["updated_at"], str) else updated["updated_at"]
    
    return ClientResponse(**updated)

@api_router.delete("/clients/{client_id}")
async def delete_client(client_id: str, admin: dict = Depends(require_admin)):
    result = await db.clients.delete_one({"id": client_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Client not found")
    # Also delete related payments and addons
    await db.payments.delete_many({"client_id": client_id})
    await db.addons.delete_many({"client_id": client_id})
    return {"message": "Client deleted"}

# ==================== PAYMENT ENDPOINTS ====================

@api_router.post("/payments", response_model=PaymentResponse)
async def create_payment(payment: PaymentCreate, current_user: dict = Depends(get_current_user)):
    # Verify client exists
    client = await db.clients.find_one({"id": payment.client_id}, {"_id": 0})
    if not client:
        raise HTTPException(status_code=404, detail="Client not found")
    
    payment_id = str(uuid.uuid4())
    now = datetime.now(timezone.utc).isoformat()
    
    payment_doc = {
        "id": payment_id,
        **payment.model_dump(),
        "created_at": now
    }
    await db.payments.insert_one(payment_doc)
    
    # Convert datetime field for response
    payment_doc["created_at"] = datetime.fromisoformat(now)
    
    return PaymentResponse(**{k: v for k, v in payment_doc.items() if k != "_id"})

@api_router.get("/payments/{client_id}", response_model=List[PaymentResponse])
async def get_client_payments(client_id: str, current_user: dict = Depends(get_current_user)):
    payments = await db.payments.find({"client_id": client_id}, {"_id": 0}).to_list(1000)
    result = []
    for p in payments:
        p["created_at"] = datetime.fromisoformat(p["created_at"]) if isinstance(p["created_at"], str) else p["created_at"]
        result.append(PaymentResponse(**p))
    return result

@api_router.delete("/payments/{payment_id}")
async def delete_payment(payment_id: str, admin: dict = Depends(require_admin)):
    result = await db.payments.delete_one({"id": payment_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Payment not found")
    return {"message": "Payment deleted"}

# ==================== ADD-ON ENDPOINTS ====================

@api_router.post("/addons", response_model=AddOnResponse)
async def create_addon(addon: AddOnCreate, current_user: dict = Depends(get_current_user)):
    # Verify client exists
    client = await db.clients.find_one({"id": addon.client_id}, {"_id": 0})
    if not client:
        raise HTTPException(status_code=404, detail="Client not found")
    
    addon_id = str(uuid.uuid4())
    now = datetime.now(timezone.utc).isoformat()
    
    gst_amount = addon.cost * GST_RATE if addon.gst_applicable else 0
    total_cost = addon.cost + gst_amount
    
    addon_doc = {
        "id": addon_id,
        **addon.model_dump(),
        "gst_amount": round(gst_amount, 2),
        "total_cost": round(total_cost, 2),
        "created_at": now
    }
    await db.addons.insert_one(addon_doc)
    
    # Convert datetime field for response
    addon_doc["created_at"] = datetime.fromisoformat(now)
    
    return AddOnResponse(**{k: v for k, v in addon_doc.items() if k != "_id"})

@api_router.get("/addons/{client_id}", response_model=List[AddOnResponse])
async def get_client_addons(client_id: str, current_user: dict = Depends(get_current_user)):
    addons = await db.addons.find({"client_id": client_id}, {"_id": 0}).to_list(1000)
    result = []
    for a in addons:
        a["created_at"] = datetime.fromisoformat(a["created_at"]) if isinstance(a["created_at"], str) else a["created_at"]
        result.append(AddOnResponse(**a))
    return result

@api_router.delete("/addons/{addon_id}")
async def delete_addon(addon_id: str, admin: dict = Depends(require_admin)):
    result = await db.addons.delete_one({"id": addon_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Add-on not found")
    return {"message": "Add-on deleted"}

# ==================== REPORTS ENDPOINTS ====================

@api_router.get("/reports/summary")
async def get_reports_summary(current_user: dict = Depends(get_current_user)):
    clients = await db.clients.find({}, {"_id": 0}).to_list(1000)
    
    total_collection = 0
    total_gst_collected = 0
    total_outstanding = 0
    
    for c in clients:
        totals = await calculate_client_totals(c["id"], c["quoted_amount"], c["gst_applicable_amount"])
        total_collection += totals["total_payments"]
        total_gst_collected += c["gst_applicable_amount"] * GST_RATE
        total_outstanding += totals["balance_amount"]
    
    # Get addon GST
    addons = await db.addons.find({}, {"_id": 0}).to_list(1000)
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
async def get_monthly_sales(current_user: dict = Depends(get_current_user)):
    clients = await db.clients.find({"status": "Closed"}, {"_id": 0}).to_list(1000)
    
    # Group by month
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
async def get_agent_performance(current_user: dict = Depends(get_current_user)):
    users = await db.users.find({"role": "sales_agent"}, {"_id": 0, "password": 0}).to_list(1000)
    clients = await db.clients.find({}, {"_id": 0}).to_list(1000)
    
    performance = []
    for user in users:
        agent_clients = [c for c in clients if c.get("sales_agent_id") == user["id"]]
        leads = len(agent_clients)
        closed = len([c for c in agent_clients if c["status"] == "Closed"])
        conversion = (closed / leads * 100) if leads > 0 else 0
        revenue = sum(c.get("quoted_amount", 0) for c in agent_clients if c["status"] == "Closed")
        
        performance.append({
            "agent_id": user["id"],
            "agent_name": user["name"],
            "leads_generated": leads,
            "deals_closed": closed,
            "conversion_rate": round(conversion, 1),
            "revenue_generated": round(revenue, 2)
        })
    
    return performance

@api_router.get("/reports/lead-sources")
async def get_lead_source_report(current_user: dict = Depends(get_current_user)):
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

# ==================== CRM INTEGRATION ENDPOINTS ====================

@api_router.post("/clients/import")
async def import_client_crm(data: CRMImport, current_user: dict = Depends(get_current_user)):
    """Import client from external CRM"""
    # Find or create sales agent
    agent = await db.users.find_one({"name": data.sales_agent}, {"_id": 0})
    agent_id = agent["id"] if agent else current_user["id"]
    
    client_id = str(uuid.uuid4())
    now = datetime.now(timezone.utc).isoformat()
    
    # Estimate GST applicable amount (50% of total)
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
        "sales_agent_id": agent_id,
        "sales_agent_name": agent["name"] if agent else current_user["name"],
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
    admin = await db.users.find_one({"email": "admin@lightbucket.com"})
    if not admin:
        admin_id = str(uuid.uuid4())
        now = datetime.now(timezone.utc).isoformat()
        await db.users.insert_one({
            "id": admin_id,
            "email": "admin@lightbucket.com",
            "name": "Admin",
            "role": "admin",
            "password": hash_password("admin123"),
            "created_at": now
        })
        return {"message": "Admin user created", "email": "admin@lightbucket.com", "password": "admin123"}
    return {"message": "Admin already exists", "email": "admin@lightbucket.com"}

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
