# Lightbucket Productions - Sales & Accounts Dashboard

## Original Problem Statement
Build a web-based Sales Frontend Dashboard for Lightbucket Productions sales team with:
- Client enquiry capture and conversion
- Quotations, GST logic (18%), advances, installments, balance tracking
- GST separation from company revenue
- Management-level reporting
- CRM integration ready

## User Personas
1. **Admin (Founder/Management)** - View-only dashboard access, manage sales agents with commission settings
2. **Sales Agent** - Operational user who adds clients, payments, updates status

## Core Requirements (Static)
- JWT-based authentication with username/password
- Role-based access: Admin (view-only) vs Sales Agent (operational)
- GST @18% calculation and separation
- Commission calculation: Percentage × Net Revenue (excl GST) on Closed clients
- Balance auto-calculation
- INR currency only

## What's Been Implemented (Jan 2026)
### Backend
- FastAPI with MongoDB
- JWT authentication with username/password
- User management with commission settings (percentage or none)
- Client CRUD with GST calculations
- Payment and Add-on management
- Reports API: summary, monthly sales, agent performance, lead sources, commission summary
- CRM import/export endpoints

### Frontend
- React with Tailwind CSS + Shadcn UI
- Pastel minimalistic light theme
- Role-based dashboards:
  - Admin: View-only dashboard, Reports, User Management
  - Sales Agent: My Dashboard with full CRUD operations
- Client status tabs (Potential/Closed/Lost)
- Payment and Add-on tracking
- Commission reports

## P0 Features (Completed)
- [x] Username/password authentication
- [x] Admin view-only dashboard
- [x] Sales agent operational dashboard
- [x] Client management with GST logic
- [x] Payment tracking
- [x] Commission setup at agent creation
- [x] Agent-wise sales and commission reports

## P1 Features (Backlog)
- [ ] Invoice generation
- [ ] Automated payment reminders
- [ ] Tally/Zoho Books export
- [ ] Client login portal

## P2 Features (Future)
- [ ] Accounts role (view-only/payment-edit)
- [ ] Webhook support for CRM
- [ ] Mobile app version

## Next Tasks
1. Invoice generation with GST breakdown
2. Email notifications for payment reminders
3. Export to accounting software
