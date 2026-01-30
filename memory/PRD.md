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

---

## Test Credentials
- **Admin:** username: `admin`, password: `admin123`
- **Test Agent:** username: `testagent`, password: `test123`

---

## Changelog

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
- Workflow validation refinements

## Future Tasks (P2)
- Invoice generation
- Automated payment reminders
- Client login portal
- Data export for Tally/Zoho Books
