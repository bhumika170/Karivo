#pragma once
#include <string>
#include <vector>
#include <unordered_map>
#include <queue>
#include <algorithm>
#include <cmath>
#include <limits>
#include <chrono>

namespace dsa {

// ─── Graph structures for Dijkstra ──────────────────────────────────────────
struct Edge {
    int   to;
    double weight;  // distance in km
};

using Graph = std::unordered_map<int, std::vector<Edge>>;

// ─── Core Data Models for DSA matching ──────────────────────────────────────
struct DonationNode {
    int         id;
    int         donor_id;
    double      quantity_remaining;
    std::string unit;
    std::string category;
    double      deadline_hours_remaining;  // > 0 means not expired
    double      lat, lon;
    std::string delivery_preference;
    bool        is_verified_donor;
};

struct RequestNode {
    int         id;
    int         ngo_id;
    double      quantity_remaining;
    std::string unit;
    std::string category;
    int         urgency_score;  // 1=LOW, 2=MEDIUM, 3=HIGH, 4=CRITICAL
    double      lat, lon;
    std::string delivery_preference;
    bool        is_verified_ngo;
};

struct AllocationResult {
    int         donation_id;
    int         request_id;
    double      quantity_allocated;
    std::string unit;
    double      distance_km;
    double      priority_score;
};

struct EvalMetrics {
    std::string strategy;
    int         eligible_donations     = 0;
    int         candidate_matches      = 0;
    int         allocated_donations    = 0;
    int         unallocated_donations  = 0;
    double      quantity_allocated     = 0.0;
    double      unmet_demand           = 0.0;
    double      deadline_success_rate  = 0.0;
    double      simulated_route_km     = 0.0;
    int         candidates_considered  = 0;
    double      execution_time_ms      = 0.0;
};

// ─── Haversine Distance Formula ─────────────────────────────────────────────
inline double haversine(double lat1, double lon1, double lat2, double lon2) {
    if (std::abs(lat1) < 1e-6 && std::abs(lon1) < 1e-6) return 2.5;
    if (std::abs(lat2) < 1e-6 && std::abs(lon2) < 1e-6) return 2.5;
    constexpr double R = 6371.0;
    double dLat = (lat2 - lat1) * M_PI / 180.0;
    double dLon = (lon2 - lon1) * M_PI / 180.0;
    double a = std::sin(dLat / 2.0) * std::sin(dLat / 2.0) +
               std::cos(lat1 * M_PI / 180.0) * std::cos(lat2 * M_PI / 180.0) *
               std::sin(dLon / 2.0) * std::sin(dLon / 2.0);
    double c = 2.0 * std::atan2(std::sqrt(a), std::sqrt(1.0 - a));
    return R * c;
}

// ─── Dijkstra Shortest-Path Algorithm ───────────────────────────────────────
inline std::unordered_map<int, double> dijkstra(const Graph& graph, int source) {
    using PQEntry = std::pair<double, int>;
    std::priority_queue<PQEntry, std::vector<PQEntry>, std::greater<PQEntry>> pq;

    std::unordered_map<int, double> dist;
    for (const auto& pair : graph) {
        dist[pair.first] = std::numeric_limits<double>::infinity();
    }
    dist[source] = 0.0;
    pq.push({0.0, source});

    while (!pq.empty()) {
        auto top_item = pq.top();
        double d = top_item.first;
        int u = top_item.second;
        pq.pop();

        if (d > dist[u]) continue;

        auto it = graph.find(u);
        if (it != graph.end()) {
            for (const auto& edge : it->second) {
                double nd = dist[u] + edge.weight;
                if (nd < dist[edge.to]) {
                    dist[edge.to] = nd;
                    pq.push({nd, edge.to});
                }
            }
        }
    }
    return dist;
}

// ─── Priority Score Calculation ─────────────────────────────────────────────
inline double priorityScore(const DonationNode& d, const RequestNode& r) {
    double dist = haversine(d.lat, d.lon, r.lat, r.lon);
    double score = 0.0;
    score += r.urgency_score * 25.0;
    double hrs = std::max(0.1, d.deadline_hours_remaining);
    score += (100.0 / (hrs + 1.0));
    score -= dist * 1.2;
    double coverage = std::min(d.quantity_remaining / (r.quantity_remaining + 1e-6), 2.0);
    score += coverage * 10.0;
    return score;
}

// ─── Bipartite Matching with Greedy Prioritized Allocation ───────────────────
inline std::vector<AllocationResult> greedyAllocate(
    std::vector<DonationNode>& donations,
    std::vector<RequestNode>&  requests,
    int& candidates_considered_out)
{
    std::unordered_map<int, double> donRemaining;
    std::unordered_map<int, double> reqRemaining;
    for (const auto& d : donations) donRemaining[d.id] = d.quantity_remaining;
    for (const auto& r : requests)  reqRemaining[r.id] = r.quantity_remaining;

    using Candidate = std::tuple<double, int, int>;
    std::priority_queue<Candidate> pq;

    for (const auto& d : donations) {
        for (const auto& r : requests) {
            if (d.category != r.category) continue;
            if (d.unit != r.unit) continue;
            if (!d.is_verified_donor || !r.is_verified_ngo) continue;
            if (d.deadline_hours_remaining <= 0) continue;

            double score = priorityScore(d, r);
            pq.push({score, d.id, r.id});
        }
    }

    candidates_considered_out = static_cast<int>(pq.size());
    std::vector<AllocationResult> results;

    while (!pq.empty()) {
        auto top_cand = pq.top();
        double score = std::get<0>(top_cand);
        int did      = std::get<1>(top_cand);
        int rid      = std::get<2>(top_cand);
        pq.pop();

        double drem = donRemaining[did];
        double rrem = reqRemaining[rid];
        if (drem <= 0.0 || rrem <= 0.0) continue;

        double allocQty = std::min(drem, rrem);
        if (allocQty <= 0.0) continue;

        double dist = 0.0;
        std::string unit = "";
        int target_did = did;
        int target_rid = rid;
        auto dit = std::find_if(donations.begin(), donations.end(), [target_did](const auto& x) { return x.id == target_did; });
        auto rit = std::find_if(requests.begin(), requests.end(), [target_rid](const auto& x) { return x.id == target_rid; });
        if (dit != donations.end() && rit != requests.end()) {
            dist = haversine(dit->lat, dit->lon, rit->lat, rit->lon);
            unit = dit->unit;
        }

        results.push_back({ did, rid, allocQty, unit, dist, score });
        donRemaining[did] -= allocQty;
        reqRemaining[rid] -= allocQty;
    }

    return results;
}

// ─── Baseline Allocator (FIFO without heuristic prioritization) ─────────────
inline std::vector<AllocationResult> baselineAllocate(
    std::vector<DonationNode>& donations,
    std::vector<RequestNode>&  requests,
    int& candidates_considered_out)
{
    std::unordered_map<int, double> donRemaining;
    std::unordered_map<int, double> reqRemaining;
    for (const auto& d : donations) donRemaining[d.id] = d.quantity_remaining;
    for (const auto& r : requests)  reqRemaining[r.id] = r.quantity_remaining;

    std::vector<AllocationResult> results;
    candidates_considered_out = 0;

    for (const auto& d : donations) {
        if (donRemaining[d.id] <= 0.0) continue;
        for (const auto& r : requests) {
            if (reqRemaining[r.id] <= 0.0) continue;
            if (d.category != r.category) continue;
            if (d.unit != r.unit) continue;
            if (d.deadline_hours_remaining <= 0) continue;
            if (!d.is_verified_donor || !r.is_verified_ngo) continue;

            ++candidates_considered_out;
            double allocQty = std::min(donRemaining[d.id], reqRemaining[r.id]);
            if (allocQty <= 0.0) continue;

            double dist = haversine(d.lat, d.lon, r.lat, r.lon);
            results.push_back({ d.id, r.id, allocQty, d.unit, dist, 0.0 });
            donRemaining[d.id] -= allocQty;
            reqRemaining[r.id] -= allocQty;
        }
    }
    return results;
}

inline void sortByUrgency(std::vector<RequestNode>& requests) {
    std::sort(requests.begin(), requests.end(), [](const RequestNode& a, const RequestNode& b) {
        return a.urgency_score > b.urgency_score;
    });
}

inline void sortByDeadline(std::vector<DonationNode>& donations) {
    std::sort(donations.begin(), donations.end(), [](const DonationNode& a, const DonationNode& b) {
        return a.deadline_hours_remaining < b.deadline_hours_remaining;
    });
}

} // namespace dsa
