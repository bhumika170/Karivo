# System Architecture & Technical Specifications

## 1. Overview
The **Smart Food Donation & Surplus Distribution Network** is a distributed platform connecting restaurants, caterers, food donors, NGOs, and recipient organizations.

The system is constructed with a decoupled full-stack architecture:
```
React 18 Frontend (Vite + TS + GSAP + Recharts)
              ↓ HTTP / JSON REST
Crow C++17 Application Server & DSA Engine (Port 8080)
              ↓ Native MySQL Connector (TCP 3306)
MySQL 8.x / InnoDB Relational Database (foodshare)
```

## 2. Component Layers

### 2.1 Frontend Client
- **Framework:** React 18 with TypeScript and Vite.
- **Animation Engine:** GSAP 3.12 + ScrollTrigger orchestrating a 6-scene scroll-driven cinematic narrative.
- **Design System:** Custom Sage-Green design tokens (`#879B83`, `#647A60`, `#E7EDE3`, `#FAF7F0`, `#30251F`).
- **Data Visualizations:** Recharts for comparing Baseline FIFO vs C++ DSA allocation throughput and latency.

### 2.2 Backend & DSA Engine
- **Language:** C++17 compiled via Clang / GCC with `-O2` optimizations.
- **Web Framework:** Crow micro-framework REST server with multi-threaded socket handling.
- **Security:** HMAC-SHA256 session token generation and cryptographic password verification via OpenSSL.
- **DSA Engine:**
  - `std::unordered_map` for candidate lookups.
  - `std::priority_queue` for multi-metric match ranking (urgency, deadline proximity, distance, quantity match).
  - Bipartite matching with greedy allocation.
  - Dijkstra shortest-path algorithm for delivery routing on graph topologies.

### 2.3 Database
- **Engine:** MySQL InnoDB with foreign keys, transactional integrity (`START TRANSACTION`, `COMMIT`, `ROLLBACK`), and check constraints.

