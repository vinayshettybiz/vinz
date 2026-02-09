# Lightbucket Productions - Sales & Accounts Dashboard

## Product Overview
A full-stack web application for managing sales inquiries, clients, quotations, and payments for Lightbucket Productions.

## Core Problem
Track sales revenue while separating GST amounts (which are a liability, not company income) and provide clear reporting for management.

---

## User Roles & Permissions

### Admin (View-Only + User Management)
- **CAN:** View dashboards (sales, cash flow, outstanding), reports (agent-wise performance), manage sales agents, define commission rules
- **CANNOT:** Add/edit clients, quotes, or payments

### Sales Agent (Operational Role)
- **CAN:** Add inquiries, manage own clients, update status, add payments, manage add-ons, view own reports
- **CANNOT:** View company-wide dashboards or other agents' data

---

## Technical Stack
- **Backend:** FastAPI, Python
- **Frontend:** React.js, Tailwind CSS, Shadcn UI
- **Database:** MongoDB
- **Authentication:** JWT (username/password based)

---

## Implemented Features

### Authentication ✅
- JWT-based login with username/password
- Role-based access control (Admin/Sales Agent)
- Token expiration handling

### User Management ✅ (Fixed Jan 30, 2026)
- Admin can create/edit/delete sales agents
- Commission settings (percentage or none)
- Performance stats per agent

### Client Management ✅
- CRUD for clients
- Status workflow: Potential → Awaiting Advance → Closed / Lost
- Quote locking after "Awaiting Advance"
- Lost reason with production manager approval for "super busy" cases

### Quote Builder ✅ (NEW - Feb 9, 2026)
- Event selection with 9 event types: Haldi, Mehendi, Sangeeth, Cocktail, Pellikutru, Pellikuduku, Wedding, Reception, Beegruoota
- Resource allocation per event: Photographers, Videographers, Drone, LED Walls, Live Stream
- Interactive table showing events grouped by date with venue and resource counts
- Total crew calculation per event
- Download Quote button generates printable HTML with LIGHTBUCKET PRODUCTIONS branding
- Quote locking: quote_events locked after status changes from Potential to Awaiting Advance
- Add Event modal for easy event creation

### Deliverables Selection ✅ (NEW - Feb 9, 2026)
- Part of Quote Builder (selectable during Potential stage)
- 9 deliverables available with dynamic fields:
  - Timeless Frames (number of pictures)
  - Cinematic Wedding Film (duration, number of reels)
  - Full Feature Film (duration)
  - Albums (photo count, leaflets, quantity)
  - Personalized Consultation
  - Secure Cloud Access
  - Drone Coverage (events covered)
  - Live Streaming (platform, events)
  - LED Wall (size, events)
- Custom deliverables support (free text)
- Locked after quote moves to Awaiting Advance

### External CRM Integration ✅ (NEW - Feb 9, 2026)
- **Auto-sync to Album SLA Tracker** when client status changes to "Closed"
- **No manual data entry** - Sales data flows automatically to production CRM
- **Data synced (NO PRICING):**
  - Client ID, Name, Email, Phone
  - Event Date, Events, Location
  - Sales Agent Name
  - Status: "Confirmed", Payment Pending: false
  - Services Offered (mapped from deliverables):
    - Timeless Frames → Candid Photography
    - Cinematic Wedding Film → Candid Film
    - Albums → Premium Album
    - Reels (auto-generated from film deliverable)
    - Custom deliverables synced as-is
- **Manual re-sync** available via refresh button
- **Sync status tracking**: Shows "Synced" or "Pending" in CRM Dashboard
- **External CRM Link**: Direct link to Album SLA Tracker

### CRM Dashboard ✅ (NEW - Feb 9, 2026)
- Auto-synced when client status changes to "Closed"
- Available from sidebar for all users (Sales Agents see only their clients)
- **Stats Overview:**
  - Total Closed Clients
  - Total Deliverables
  - Upcoming Events
- **Search** by name, email, location, or phone
- **Synced Clients Table** showing:
  - Client name & event type
  - Contact (email, phone)
  - Event Date
  - Location / Venue
  - Deliverables count
  - View action
- **Detail Modal** with:
  - Client Details (email, phone)
  - Event Details (date, location, venue)
  - Selected Deliverables with all field values (photo count, duration, reels, leaflets, etc.)

### Production Handoff View ✅ (NEW - Feb 9, 2026)
- Read-only view available only for **Closed** clients
- **Production Direction Notes** - MANDATORY before downloading PDF
  - Single textarea for creative direction, special instructions, client call notes
  - Must be saved before "Download Production Sheet" is enabled
  - Included in generated PDF under "Production Direction Notes" section
- **Download Production Sheet** button generates printable PDF
- Shows finalized quote data for production team reference
- Components:
  - **Production Direction Notes:** Mandatory notes from sales team (creative direction, client preferences, on-site contacts)
  - **Client Summary:** Client name, primary event date, location, total events
  - **Events & Resource Allocation Table:** Same format as Quote Builder with LIGHTBUCKET PRODUCTIONS header
    - Date columns, venue row, event types (green highlighted)
    - Photographer/Videographer counts with checkmarks
    - Drone, LED Walls, Live Stream boolean checkmarks
    - Total Crew row
  - **Finalized Deliverables:** List of selected deliverables with field values
  - **Equipment Requirements:** Drone Coverage, LED Walls, Live Streaming with event associations
- For non-Closed clients: Shows locked message with current status badge
- PDF includes internal production note about scope changes

### Payment Tracking ✅
- Payment stages: Advance, 2nd Payment, Final Payment
- Workflow validation (advance only after quote closure)
- Balance calculation

### Add-ons Management ✅
- Add-ons with GST applicability
- Auto-update of project totals

### Reports & Analytics ✅ (Enhanced Jan 30, 2026)
- **Event-Based Sales:** Revenue by Event Date with month-wise balance
- **Cash Flow:** Money received by Payment Date
- **Advance Tracking:** Advances with event details
- **Agent Performance:** Leads, conversion, revenue (Admin only)
- **Commission Report:** Commission calculations (Admin only)
- **XLS Download:** Export reports to Excel with monthly summary sheets
- **Sales Agent Access:** Agents can now view their own reports

---

## GST Workflow (Updated Jan 30, 2026) ✅
**Important:** GST is NOT entered when creating a new client. The workflow is:
1. **Create Client (Potential status):** Only basic info + Quoted Amount (Pre-GST)
2. **Close Quote (Move to Awaiting Advance):** GST Applicable Amount is entered at this stage
3. **GST @18% is automatically calculated** and quote is locked

---

## Dashboard Tables (Updated Jan 30, 2026) ✅
**Conditional columns based on tab:**
- **Potential / Lost tabs:** Show Customer, Event, Quoted Amount, Source, Status
- **Closed / Awaiting / All tabs:** Also show GST (18%), Balance columns

---

## API Endpoints

### Auth
- `POST /api/auth/login` - User login
- `GET /api/auth/me` - Get current user

### Users (Admin only for create/update/delete)
- `GET /api/users` - List users
- `POST /api/users` - Create sales agent
- `PUT /api/users/{id}` - Update user
- `DELETE /api/users/{id}` - Delete user

### Clients
- `GET /api/clients` - List clients (filtered by role)
- `POST /api/clients` - Create client (without GST)
- `PUT /api/clients/{id}` - Update client
- `POST /api/clients/{id}/status` - Change status (includes GST input for Awaiting Advance)

### Payments
- `POST /api/payments` - Add payment
- `GET /api/payments/{client_id}` - Get client payments

### Add-ons
- `POST /api/addons` - Add add-on
- `GET /api/addons/{client_id}` - Get client add-ons

### Reports (Both Admin and Sales Agent)
- `GET /api/reports/dashboard-widgets` - Summary widgets
- `GET /api/reports/event-sales` - Event-based sales with balance breakdown
- `GET /api/reports/cash-flow` - Cash flow report
- `GET /api/reports/advances` - Advance tracking
- `GET /api/reports/agent-performance` - Agent performance (Admin only)
- `GET /api/reports/commission-summary` - Commission report (Admin only)

### Quote Builder
- `GET /api/reference/quote-event-types` - Get list of event types for quote
- `GET /api/reference/quote-resources` - Get list of resources for allocation
- `GET /api/clients/{id}/quote-pdf` - Generate quote PDF/HTML

### Deliverables Tracker
- `GET /api/reference/deliverables` - Get list of deliverables
- `GET /api/clients/{id}/deliverables` - Get client deliverables
- `PUT /api/clients/{id}/deliverables` - Update deliverables (Closed clients only)

### Production Handoff
- `PUT /api/clients/{id}/production-notes` - Save production direction notes (mandatory before PDF)
- `GET /api/clients/{id}/production-pdf` - Generate production handoff sheet PDF (Closed clients only, requires notes)

---

## Test Credentials
- **Admin:** username: `admin`, password: `admin123`
- **Test Agent:** username: `testagent`, password: `test123`

---

## Changelog

### Feb 9, 2026 (Session 2)
- **FEATURE: Production Handoff PDF** - Added Download Production Sheet button
  - Generates professional PDF with LIGHTBUCKET PRODUCTIONS branding
  - Includes Client Summary, Events & Resource Allocation, Deliverables, Equipment Requirements
  - Internal production note about scope change approval process
  - API endpoint: `GET /api/clients/{id}/production-pdf`
- **FEATURE: Production Handoff View** - Read-only view for Closed clients showing finalized quote data
  - Client Summary: Name, primary event date, location, total events
  - Events & Resource Allocation table: Same format as Quote Builder
  - Finalized Deliverables: List with field values and custom items
  - Equipment Requirements: Drone, LED Walls, Live Streaming with event associations
  - Locked message for non-Closed clients with status badge

### Feb 9, 2026 (Session 1)
- **FEATURE: Quote Builder** - New component for creating quotes with events and resource allocation
  - 9 event types: Haldi, Mehendi, Sangeeth, Cocktail, Pellikutru, Pellikuduku, Wedding, Reception, Beegruoota
  - Resource allocation per event: Photographers, Videographers, Drone, LED Walls, Live Stream
  - Interactive table grouped by date with venue and crew counts
  - Download Quote functionality generating LIGHTBUCKET PRODUCTIONS branded HTML
  - Quote locking after status moves to Awaiting Advance
- **FEATURE: Deliverables Tracker** - Track deliverables for Closed clients (for CRM integration)
  - 6 deliverables: Timeless Frames, Cinematic Wedding Film, Full Feature Film, Albums, Personalized Consultation, Secure Cloud Access
  - Progress bar and completion tracking
- **UI: Client Detail Tabs** - Added tabs: Quote, Payments, Deliverables, Production
- **API: New Endpoints** - quote-event-types, quote-resources, deliverables, quote-pdf

### Jan 30, 2026 (Session 2)
- **GST WORKFLOW FIX:** Removed GST field from Add Client form. GST is now entered only when closing quote (moving to Awaiting Advance)
- **DASHBOARD FIX:** Added proper column headers to agent dashboard table
- **BALANCE COLUMN:** Added Balance column to client tables (conditional for Closed/Awaiting tabs)
- **REPORTS BALANCE:** Added Total Balance widget and month-wise balance breakdown in Event Sales report
- **XLS EXPORT:** Enhanced to include balance data and monthly summary sheet

### Jan 30, 2026 (Session 1)
- **BUG FIX:** Fixed User Management KeyError - filtered users without username field
- **FEATURE:** Added XLS download to all reports
- **FEATURE:** Sales agents can now access Reports page (their own data only)
- **UI:** Added "My Reports" link in Sales Agent navigation

---

## Upcoming Tasks (P1)
- CRM integration endpoint (`POST /api/clients/import`)
- Dynamic cost calculation for quotes based on resources and deliverables
- Clean up duplicate test data
- Full User Acceptance Testing of Quote Builder → Production Handoff workflow

## Future Tasks (P2)
- Invoice generation
- Automated payment reminders
- Client login portal
- Data export for Tally/Zoho Books
