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
- **Event-Based Sales:** Revenue by Event Date
- **Cash Flow:** Money received by Payment Date
- **Advance Tracking:** Advances with event details
- **Agent Performance:** Leads, conversion, revenue (Admin only)
- **Commission Report:** Commission calculations (Admin only)
- **XLS Download:** Export reports to Excel
- **Sales Agent Access:** Agents can now view their own reports

---

## API Endpoints

### Auth
- `POST /api/auth/login` - User login
- `GET /api/auth/me` - Get current user

### Users (Admin only for create/update/delete)
- `GET /api/users` - List users (filters legacy records without username)
- `POST /api/users` - Create sales agent
- `PUT /api/users/{id}` - Update user
- `DELETE /api/users/{id}` - Delete user

### Clients
- `GET /api/clients` - List clients (filtered by role)
- `POST /api/clients` - Create client (Sales Agent only)
- `PUT /api/clients/{id}` - Update client
- `POST /api/clients/{id}/status` - Change status

### Payments
- `POST /api/payments` - Add payment
- `GET /api/payments/{client_id}` - Get client payments

### Add-ons
- `POST /api/addons` - Add add-on
- `GET /api/addons/{client_id}` - Get client add-ons

### Reports (Both Admin and Sales Agent)
- `GET /api/reports/dashboard-widgets` - Summary widgets
- `GET /api/reports/event-sales` - Event-based sales report
- `GET /api/reports/cash-flow` - Cash flow report
- `GET /api/reports/advances` - Advance tracking
- `GET /api/reports/agent-performance` - Agent performance (Admin only)
- `GET /api/reports/commission-summary` - Commission report (Admin only)

---

## Database Schema

### users
```
{ id, username, password, name, email?, role, commission_type, commission_percentage, created_at }
```

### clients
```
{ id, customer_name, event_date, events, location, email, phone, quoted_amount, gst_applicable_amount, gst_amount, total_project_value, sales_agent_id, status, lost_reason?, production_approval?, quote_locked, created_at, updated_at }
```

### payments
```
{ id, client_id, payment_stage, amount_received, mode_of_payment, account_received_in, date_received, created_at }
```

### addons
```
{ id, client_id, addon_type, cost, gst_applicable, gst_amount, total_cost, added_date, created_at }
```

---

## Test Credentials
- **Admin:** username: `admin`, password: `admin123`
- **Test Agent:** username: `testagent`, password: `test123`

---

## Changelog

### Jan 30, 2026
- **BUG FIX:** Fixed User Management KeyError - filtered users without username field
- **FEATURE:** Added XLS download to all reports (Event Sales, Cash Flow, Advances)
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
