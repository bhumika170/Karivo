# REST API Specification

The Crow C++ backend exposes RESTful endpoints with standard JSON request/response formats.

## Base URL
`http://localhost:8080/api`

---

## 1. Authentication & Onboarding

### `POST /api/auth/register`
Creates an account (donor or NGO).
- **Body:** `{ "email": string, "password": string, "full_name": string, "role": "donor"|"ngo", "organization_name": string, "contact_number": string }`
- **Response:** `201 Created` with session token & user info.

### `POST /api/auth/login`
Authenticates via email & password.
- **Body:** `{ "email": string, "password": string }`
- **Response:** `200 OK` with session token & user info.

### `POST /api/auth/google`
Authenticates via Google Identity Services token.
- **Body:** `{ "credential": string }`
- **Response:** `200 OK` with session token & user info.

### `GET /api/auth/me`
Retrieves authenticated user profile.
- **Header:** `Authorization: Bearer <token>`
- **Response:** `200 OK`

### `POST /api/auth/story-seen`
Marks cinematic story as viewed.
- **Header:** `Authorization: Bearer <token>`
- **Response:** `200 OK`

### `PATCH /api/profile`
Updates address and regulatory registration details.
- **Header:** `Authorization: Bearer <token>`
- **Body:** `{ "address": string, "fssai_license"?: string, "registration_number"?: string }`

---

## 2. Donations

### `GET /api/donations`
Returns active, unexpired food donations for the public feed.
- **Response:** `200 OK`

### `POST /api/donations`
Creates a surplus food donation (Donors only).
- **Header:** `Authorization: Bearer <token>`
- **Body:** `{ "category": string, "food_title": string, "food_type": string, "quantity": number, "unit": string, "prep_time": string, "collection_deadline": string, "pickup_location": string, "delivery_preference": string }`

### `GET /api/donations/mine`
Returns donations published by the caller.

---

## 3. NGO Requests

### `POST /api/requests`
Submits a hunger relief demand request.
- **Header:** `Authorization: Bearer <token>`
- **Body:** `{ "category": string, "quantity": number, "unit": string, "urgency": "LOW"|"MEDIUM"|"HIGH"|"CRITICAL", "location": string, "delivery_preference": string }`

### `GET /api/requests/mine`
Returns active requests created by the calling NGO.

---

## 4. Allocations & DSA Execution

### `POST /api/allocations/run`
Executes C++ DSA allocation engine (Priority Queue + Bipartite Matching + Transactional commit).
- **Header:** `Authorization: Bearer <token>`
- **Response:** `200 OK` with count and total quantity matched.

### `GET /api/allocations`
Lists completed allocations.

---

## 5. Administration & Performance Benchmarking

### `GET /api/admin/users`
Lists registered users with verification status.

### `POST /api/admin/users/<id>/verify`
Approves or rejects a donor/NGO verification application.
- **Body:** `{ "action": "approve"|"reject" }`

### `POST /api/admin/dsa-eval`
Executes real-time benchmarking comparing Baseline FIFO vs C++ DSA Greedy + Dijkstra.
- **Response:** `200 OK` containing candidates considered, latency in ms, distance in km, and quantity allocated.

