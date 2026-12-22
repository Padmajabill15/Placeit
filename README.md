# 🎓 PlaceIt – Internship & Placement Management System

Full-stack project built from the ER diagram: **React (Vite) + Node.js/Express + MySQL**.

## Features
- 10 modules: Departments, Coordinators (with Head/Subordinate "reports to"), Companies, Students (composite name, multi-valued phones, derived age), Internships, Applications, Internship Records (weak entity, composite PK), Placement Drives, Drive Registrations (ternary relationship), Placement Offers
- Full CRUD (Add / Edit / Delete / Search) with data stored in MySQL
- Validation on **both** frontend and backend (same rules file `validate.js`): required fields, name/email/phone formats, CGPA 0–10, age 17–40, no future application dates, end date ≥ start date, etc.
- Business rules: student CGPA must meet drive eligibility, an offer needs a registration first, applications must be before the internship deadline, duplicate & foreign-key errors shown as friendly messages
- **Admin login**: visitors only see the home page, Companies, Internships (without the coordinator's name), Placement Drives and Placement Offers (without the student's name), and can register as a student or for a drive. The student list is never shown to them; all other data, and every change, needs the admin email and password (enforced by the API, not just hidden in the UI)
- Animated glassmorphism UI (Framer Motion), dashboard with live counts and charts, toast notifications, fully responsive (mobile card view + slide-in menu)

## The flow
1. **Student** creates an account, adds skills and a resume link, and sees the internships and drives they qualify for
2. **Student** applies in one click; a company apply link is shown when there is one
3. **Admin** opens **Applicants**: shortlists, schedules interviews and makes offers
4. **Student** gets a notification at every step and tracks it under **My Applications**
5. **Student** accepts or declines the offer

Students only ever see their own data. Students added by the college (or who forgot their password) use a one-time code: **Students → key icon**, then **Student login → have a code?**
Notifications are shown inside the app; it does not send email or SMS.

## Requirements
Node.js 18+, MySQL 8.0+, MySQL Workbench

## Setup
### 1. Database
Open **MySQL Workbench** → connect as `root` / `root123` → File ▸ Open SQL Script → `database/database.sql` → run all (⚡). This creates `internship_placement_db` with tables, constraints, a view and sample data.

### 2. Backend
```bash
cd backend
npm install
npm start        # http://localhost:5000
```
DB settings are in `backend/.env` (user `root`, password `root123`). You should see "✅ Connected to MySQL".

To log in as admin, set `ADMIN_EMAIL` (default `admin@gmail.com`) and `ADMIN_PASSWORD` (8 characters or more) in `backend/.env` and restart. Without a password only the public pages work.
On Vercel, add both under Project Settings > Environment Variables, then redeploy.

### 3. Frontend (new terminal)
```bash
cd frontend
npm install
npm run dev      # open http://localhost:5173
```

## Structure
```
database/database.sql   all CREATE TABLE + sample INSERT queries
backend/server.js       Express REST API (generic CRUD + stats + business rules)
backend/schema.js       entity definitions (fields + validation rules)
backend/migrate.js      adds new columns and tables to an existing database on start
backend/flow.js         applying, stages and notifications
backend/portal.js       student login, student pages and the admin applicants API
backend/register.js     public registration forms
backend/validate.js     shared validator (copied to frontend/src)
frontend/src/           React app (Dashboard, EntityPage, Layout)
```

## API
`GET /api/session` · `POST /api/login` · `POST /api/logout` · `GET /api/meta` · `GET /api/register` · `POST /api/register/student` · `POST /api/register/drive` · `/api/portal/*` (student) · `/api/admin/*` (admin) · `GET /api/stats` · `GET /api/:entity` · `GET /api/:entity/options` · `POST /api/:entity` · `PUT /api/:entity/:id` · `DELETE /api/:entity/:id`
(composite keys use `_`, e.g. `/api/internship_record/1_2`)

## Troubleshooting
- **Cannot connect to MySQL** → start MySQL service, check password in `backend/.env`
- **Database not found** → run `database/database.sql` again
- **Port in use** → change `PORT` in `.env` and the proxy in `frontend/vite.config.js`
