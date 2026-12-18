# Data Structures and Algorithms (DSA) Engine

This project fulfills Computer Engineering DSA mini-project criteria by implementing real core algorithms in native **C++17** rather than scripting layers or database triggers.

---

## 1. Hash Maps (`std::unordered_map`)
- **Use Case:**
  - O(1) average lookup of candidate records and tracking remaining balances during multi-match greedy steps (`donRemaining`, `reqRemaining`).
  - Graph adjacency representation in Dijkstra's algorithm.
- **Complexity:** Average $O(1)$ lookup and insertion; Worst-case $O(N)$ on heavy hash collisions.

---

## 2. Priority Queue (`std::priority_queue`)
- **Use Case:**
  - Max-Heap sorting feasible bipartite edges by calculated `priorityScore(d, r)` in $O(\log K)$ per extraction.
  - Min-Heap in Dijkstra's algorithm to retrieve the closest unexplored vertex in $O(\log V)$.
- **Multi-Factor Priority Scoring Formula:**
  $$\text{Score}(d, r) = 25 \times \text{Urgency}(r) + \frac{100}{\text{DeadlineHours}(d) + 1} - 1.2 \times \text{Distance}(d, r) + 10 \times \min\left(\frac{Q_d}{Q_r}, 2\right)$$
  - **Urgency factor:** Prioritizes critical famine relief needs.
  - **Deadline factor:** Prioritizes perishable items expiring soonest.
  - **Distance penalty:** Minimizes transit degradation and logistics overhead.
  - **Capacity match:** Maximizes full fulfillment without excess splitting.

---

## 3. Bipartite Graph Matching & Greedy Allocation
- **Structure:** Bipartite graph $G = (U, V, E)$ where $U$ represents available donations, $V$ represents open requests, and $E$ represents feasible allocation pairs satisfying:
  - $\text{Category}(u) = \text{Category}(v)$
  - $\text{Unit}(u) = \text{Unit}(v)$
  - $\text{Verified}(u) \land \text{Verified}(v) = \text{true}$
  - $\text{DeadlineHours}(u) > 0$
- **Algorithm:**
  1. Build bipartite candidate edges into max-heap.
  2. While heap is not empty:
     - Pop edge $(u, v)$ with highest priority score.
     - Allocate $\min(\text{rem}_u, \text{rem}_v)$.
     - Deduct allocated quantity from balances.
  3. Commit transactionally to MySQL.
- **Complexity:** $O(|E| \log |E|)$ where $|E| \le |U| \times |V|$.

---

## 4. Dijkstra's Shortest Path Algorithm
- **Structure:** Weighted adjacency list `std::unordered_map<int, std::vector<Edge>>` representing the transit network.
- **Algorithm:**
  - Maintained with a min-heap priority queue.
  - Calculates minimal simulated route distance across urban transit junctions between donor warehouses, collection hubs, and distribution shelters.
- **Complexity:** $O((V + E) \log V)$.

---

## 5. Sorting (`std::sort`)
- Used for pre-ordering candidate sets by deadline proximity and urgency tiers.
- **Complexity:** $O(N \log N)$ IntroSort (Quicksort + Heapsort fallback).

