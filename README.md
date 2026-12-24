# GradPath

GradPath is an academic advising and graduation planning web app built with React, FastAPI, and PostgreSQL. It helps students, advisors, and admins track degree progress, manage transcripts, generate semester-by-semester course recommendations, and simulate graduation plans.

## Features

- **Role-based access:** Separate workflows for students, advisors, and admins using JWT authentication.
- **Curriculum management:** Admin dashboard for managing institutes, degrees, majors, courses, prerequisites, credit limits, and semester eligibility.
- **Transcript & progress tracking:** Manual transcript editing, PDF transcript parsing with Gemini, in-progress course tracking, and automatic GPA/risk calculations.
- **Course recommendations:** General (prerequisites-only, default) and Personalized (preferences, past performance, and Gemini AI) pathways with conditional summer scheduling and bachelor milestone checks.
- **Graduation simulation:** Drag-and-drop semester planner with real-time rule validation and workload risk feedback.
- **AI advisor chat:** Context-grounded chat explaining why courses were recommended and scheduled as shown.

## Tech Stack

- **Frontend:** React, React Router, Vite, Lucide React
- **Backend:** FastAPI, SQLAlchemy, Pydantic, PyJWT, bcrypt
- **Database:** PostgreSQL
- **AI:** Google Gemini API

## Getting Started

### Prerequisites

- Python 3.11+
- Node.js 18+
- PostgreSQL database

### 1. Environment Variables

Create a `server/.env` file:

```env
DATABASE_URL=postgresql://USER:PASSWORD@HOST:5432/DB_NAME
JWT_SECRET_KEY=your_secret_key
GEMINI_API_KEY=your_gemini_api_key
```

### 2. Run the Backend

From the project root:

```bash
python -m venv server/venv
# Windows (PowerShell)
.\server\venv\Scripts\Activate.ps1
# macOS / Linux
source server/venv/bin/activate

pip install -r server/requirements.txt
python -m server.shared.db.create_tables
uvicorn server.src.main:app --reload
```

The API runs at `http://localhost:8000` with interactive docs at `http://localhost:8000/docs`.

### 3. Run the Frontend

In a separate terminal:

```bash
cd client
npm install
npm run dev
```

The app runs at `http://localhost:5173` and proxies `/api` requests to the backend.

To create a production build served directly by FastAPI from `client/dist`:

```bash
cd client
npm run build
```
