# Smart Food Donation & Surplus Distribution Network

A modern web application connecting restaurants, caterers, food donors, NGOs, and recipient shelters to redistribute surplus food efficiently.

Developed as a **Computer Engineering Data Structures & Algorithms (DSA)** project.

---

## Key Features

1. **Google-Connected Authentication First:**
   - Unauthenticated visitors are directed to login/register before any experience starts.
   - Profile completion and onboarding verification.
2. **Cinematic Scroll-Controlled Story:**
   - Six-scene reversible animation orchestrated with **GSAP ScrollTrigger**.
   - Scrolling forward advances the narrative; scrolling backward reverses it smoothly.
   - Includes Skip Story and Replay controls.
3. **Responsive Homepage & Design System:**
   - Built on a sage-green and warm ivory aesthetic (`#879B83`, `#647A60`, `#E7EDE3`, `#FAF7F0`, `#30251F`).
   - Clean alignment, responsive typography, and how-it-works cards.
4. **Role-Based Dashboards:**
   - **Donor Dashboard:** Create donations with category, prep-time, shelf life, and delivery preference.
   - **NGO Dashboard:** Post requests with urgency tiers and browse available food donations.
   - **Admin Dashboard:** Review verification documents, trigger allocation runs, and monitor audit logs.
5. **C++17 DSA Engine:**
   - **Hash Maps (`std::unordered_map`):** Fast candidate lookups and entity indexing.
   - **Priority Queue (`std::priority_queue`):** Multi-factor priority score ranking.
   - **Bipartite Graph Matching:** Constrained bipartite pairing between donations and requests.
   - **Greedy Allocation Strategy:** Transactional allocation with balance tracking.
   - **Dijkstra's Shortest Path:** Simulated delivery routing calculations.
   - **DSA Evaluation Module:** Side-by-side performance benchmarks (Baseline FIFO vs DSA Greedy + Dijkstra).
6. **Relational Database Integrity:**
   - MySQL 8.x schema with InnoDB transactions, foreign keys, and views.

---

## Project Structure

```
DSA/
├── backend/                  # C++17 Crow REST API & DSA Engine
│   ├── include/
│   │   ├── crow.h            # Crow REST framework
│   │   ├── database/         # MySQL connection & transaction wrapper
│   │   ├── dsa/              # Real C++ DSA implementations
│   │   ├── models/           # Domain entity structs
│   │   └── services/         # Authentication and business logic
│   ├── src/main.cpp          # Crow route controllers
│   ├── Makefile              # Native Clang/GCC build script
│   └── CMakeLists.txt        # CMake build configuration
├── database/
│   ├── schema.sql            # Full MySQL schema
│   └── seed_sample_data.sql  # Sample development seed data
├── docs/                     # Technical documentation
│   ├── animation.md
│   ├── api.md
│   ├── architecture.md
│   ├── authentication.md
│   ├── database.md
│   └── dsa_algorithms.md
├── frontend/                 # React 18 + TypeScript + Vite + GSAP
│   ├── src/
│   │   ├── context/          # Auth state provider
│   │   ├── layouts/          # Responsive App navigation layout
│   │   ├── pages/            # Login, Register, Story, Home, Dashboards
│   │   ├── services/         # API integration client
│   │   ├── styles/           # CSS design system tokens
│   │   └── types/            # TypeScript data definitions
│   └── vite.config.ts
├── .env.example
├── .gitignore
└── README.md
```

---

## Setup & Running Instructions

### 1. Database Setup
Ensure MySQL is running on port 3306:
```bash
mysql -u root -p < database/schema.sql
mysql -u root -p < database/seed_sample_data.sql
```

### 2. Backend Server (C++17)
Compile and launch the Crow backend server:
```bash
cd backend
make
./server
```
The server will start listening on `http://localhost:8080`.

### 3. Frontend Client (React)
In another terminal:
```bash
cd frontend
npm install
npm run dev
```
Open `http://localhost:3000` in your browser.

