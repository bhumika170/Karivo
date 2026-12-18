#pragma once
#include <string>
#include <vector>
#include <map>
#include <iostream>
#include <iomanip>
#include <sstream>
#include <cmath>
#include <cstdlib>
#include <cctype>
#include <algorithm>
#include <limits>
#include <unistd.h>
#include <curl/curl.h>

struct RouteResult {
    bool success = false;
    bool route_available = false;
    std::string provider = "osrm";
    std::string profile = "driving";
    std::string weight_name;
    std::string routing_strategy = "shortest_road_distance";
    double distance_km = 0.0;
    double distance_meters = 0.0;
    int duration_mins = 0;
    double duration_seconds = 0.0;
    double straight_line_km = 0.0;
    int alternatives_evaluated = 0;
    std::string summary;
    std::string error;
    std::string error_code;
    std::vector<std::pair<double, double>> path_points; // {lat, lng}
};

namespace osrm_json {

struct Value {
    enum class Type { Null, Bool, Number, String, Array, Object };
    Type type = Type::Null;
    bool b = false;
    double n = 0.0;
    std::string s;
    std::vector<Value> arr;
    std::map<std::string, Value> obj;

    const Value* get(const std::string& key) const {
        if (type != Type::Object) return nullptr;
        auto it = obj.find(key);
        return (it != obj.end()) ? &it->second : nullptr;
    }

    std::string asString(const std::string& def = "") const {
        return (type == Type::String) ? s : def;
    }

    double asNumber(double def = 0.0) const {
        return (type == Type::Number) ? n : def;
    }
};

class Parser {
    const std::string& src_;
    size_t pos_ = 0;

    void skipWs() {
        while (pos_ < src_.size() && std::isspace(static_cast<unsigned char>(src_[pos_]))) {
            ++pos_;
        }
    }

    std::string parseString() {
        if (pos_ >= src_.size() || src_[pos_] != '"') return "";
        ++pos_;
        std::string out;
        while (pos_ < src_.size()) {
            char c = src_[pos_++];
            if (c == '"') return out;
            if (c == '\\' && pos_ < src_.size()) {
                char esc = src_[pos_++];
                switch (esc) {
                    case '"': out.push_back('"'); break;
                    case '\\': out.push_back('\\'); break;
                    case '/': out.push_back('/'); break;
                    case 'b': out.push_back('\b'); break;
                    case 'f': out.push_back('\f'); break;
                    case 'n': out.push_back('\n'); break;
                    case 'r': out.push_back('\r'); break;
                    case 't': out.push_back('\t'); break;
                    case 'u':
                        if (pos_ + 4 <= src_.size()) pos_ += 4;
                        break;
                    default: out.push_back(esc); break;
                }
            } else {
                out.push_back(c);
            }
        }
        return out;
    }

    Value parseNumber() {
        size_t start = pos_;
        if (pos_ < src_.size() && src_[pos_] == '-') ++pos_;
        while (pos_ < src_.size() && (std::isdigit(static_cast<unsigned char>(src_[pos_])) ||
               src_[pos_] == '.' || src_[pos_] == 'e' || src_[pos_] == 'E' ||
               src_[pos_] == '+' || src_[pos_] == '-')) {
            ++pos_;
        }
        Value v;
        v.type = Value::Type::Number;
        try {
            v.n = std::stod(src_.substr(start, pos_ - start));
        } catch (...) {
            v.n = 0.0;
        }
        return v;
    }

public:
    explicit Parser(const std::string& s) : src_(s) {}

    Value parse() {
        skipWs();
        if (pos_ >= src_.size()) return Value{};
        char c = src_[pos_];
        if (c == '{') {
            ++pos_;
            Value v;
            v.type = Value::Type::Object;
            skipWs();
            if (pos_ < src_.size() && src_[pos_] == '}') { ++pos_; return v; }
            while (pos_ < src_.size()) {
                skipWs();
                if (pos_ >= src_.size() || src_[pos_] != '"') break;
                std::string k = parseString();
                skipWs();
                if (pos_ < src_.size() && src_[pos_] == ':') ++pos_;
                v.obj[k] = parse();
                skipWs();
                if (pos_ < src_.size() && src_[pos_] == ',') { ++pos_; continue; }
                if (pos_ < src_.size() && src_[pos_] == '}') { ++pos_; break; }
                break;
            }
            return v;
        }
        if (c == '[') {
            ++pos_;
            Value v;
            v.type = Value::Type::Array;
            skipWs();
            if (pos_ < src_.size() && src_[pos_] == ']') { ++pos_; return v; }
            while (pos_ < src_.size()) {
                v.arr.push_back(parse());
                skipWs();
                if (pos_ < src_.size() && src_[pos_] == ',') { ++pos_; continue; }
                if (pos_ < src_.size() && src_[pos_] == ']') { ++pos_; break; }
                break;
            }
            return v;
        }
        if (c == '"') {
            Value v;
            v.type = Value::Type::String;
            v.s = parseString();
            return v;
        }
        if (c == 't' && src_.compare(pos_, 4, "true") == 0) {
            pos_ += 4;
            Value v; v.type = Value::Type::Bool; v.b = true; return v;
        }
        if (c == 'f' && src_.compare(pos_, 5, "false") == 0) {
            pos_ += 5;
            Value v; v.type = Value::Type::Bool; v.b = false; return v;
        }
        if (c == 'n' && src_.compare(pos_, 4, "null") == 0) {
            pos_ += 4;
            return Value{};
        }
        if (c == '-' || std::isdigit(static_cast<unsigned char>(c))) {
            return parseNumber();
        }
        ++pos_;
        return Value{};
    }
};

} // namespace osrm_json

class OsrmRoutingService {
private:
    static size_t writeCallback(void* contents, size_t size, size_t nmemb, void* userp) {
        size_t total = size * nmemb;
        static_cast<std::string*>(userp)->append(static_cast<char*>(contents), total);
        return total;
    }

    static bool isValidCoord(double lat, double lng) {
        if (!std::isfinite(lat) || !std::isfinite(lng)) return false;
        if (lat < -90.0 || lat > 90.0 || lng < -180.0 || lng > 180.0) return false;
        if (std::abs(lat) < 1e-6 && std::abs(lng) < 1e-6) return false;
        return true;
    }

    static double haversineKm(double lat1, double lon1, double lat2, double lon2) {
        constexpr double R = 6371.0;
        double dLat = (lat2 - lat1) * M_PI / 180.0;
        double dLon = (lon2 - lon1) * M_PI / 180.0;
        double a = std::sin(dLat / 2.0) * std::sin(dLat / 2.0) +
                   std::cos(lat1 * M_PI / 180.0) * std::cos(lat2 * M_PI / 180.0) *
                   std::sin(dLon / 2.0) * std::sin(dLon / 2.0);
        double c = 2.0 * std::atan2(std::sqrt(a), std::sqrt(1.0 - a));
        return R * c;
    }

    static std::string httpGet(const std::string& url, long& http_code_out, std::string& curl_err_out) {
        CURL* curl = curl_easy_init();
        if (!curl) {
            curl_err_out = "Failed to initialize HTTP client";
            return "";
        }

        std::string response_body;
        curl_easy_setopt(curl, CURLOPT_URL, url.c_str());
        curl_easy_setopt(curl, CURLOPT_TIMEOUT, 10L);
        curl_easy_setopt(curl, CURLOPT_CONNECTTIMEOUT, 5L);
        curl_easy_setopt(curl, CURLOPT_FOLLOWLOCATION, 1L);
        curl_easy_setopt(curl, CURLOPT_WRITEFUNCTION, writeCallback);
        curl_easy_setopt(curl, CURLOPT_WRITEDATA, &response_body);
        curl_easy_setopt(curl, CURLOPT_USERAGENT, "FoodShare-OSRM-Router/1.0");

        if (access("/opt/homebrew/etc/openssl@3/cert.pem", R_OK) == 0) {
            curl_easy_setopt(curl, CURLOPT_CAINFO, "/opt/homebrew/etc/openssl@3/cert.pem");
        } else if (access("/etc/ssl/cert.pem", R_OK) == 0) {
            curl_easy_setopt(curl, CURLOPT_CAINFO, "/etc/ssl/cert.pem");
        }

        CURLcode res = curl_easy_perform(curl);
        curl_easy_getinfo(curl, CURLINFO_RESPONSE_CODE, &http_code_out);
        if (res != CURLE_OK) {
            curl_err_out = curl_easy_strerror(res);
            std::cerr << "[OSRM Routing Warning] cURL failed for " << url << ": " << curl_err_out << "\n";
        }
        curl_easy_cleanup(curl);
        return response_body;
    }

public:
    static RouteResult computeShortestRoute(double origin_lat, double origin_lng, double dest_lat, double dest_lng) {
        RouteResult result;

        const char* base_env = std::getenv("OSRM_BASE_URL");
        std::string base_url = (base_env && std::strlen(base_env) > 0)
            ? std::string(base_env)
            : "https://router.project-osrm.org";
        while (!base_url.empty() && base_url.back() == '/') {
            base_url.pop_back();
        }

        const char* prof_env = std::getenv("OSRM_PROFILE");
        std::string profile = (prof_env && std::strlen(prof_env) > 0)
            ? std::string(prof_env)
            : "driving";
        result.profile = profile;

        // 1. Validate input coordinates
        if (!isValidCoord(origin_lat, origin_lng) || !isValidCoord(dest_lat, dest_lng)) {
            result.success = false;
            result.route_available = false;
            result.error_code = "INVALID_COORDINATES";
            result.error = "Invalid source or destination coordinates. Please select valid locations on the map.";
            return result;
        }

        result.straight_line_km = std::round(haversineKm(origin_lat, origin_lng, dest_lat, dest_lng) * 100.0) / 100.0;

        // 2. Handle identical / co-located origin & destination cleanly
        if (result.straight_line_km < 0.015) {
            result.success = true;
            result.route_available = true;
            result.distance_km = 0.0;
            result.distance_meters = 0.0;
            result.duration_mins = 1;
            result.duration_seconds = 30.0;
            result.alternatives_evaluated = 1;
            result.summary = "Origin and destination are at the same location";
            result.path_points = {{origin_lat, origin_lng}, {dest_lat, dest_lng}};
            return result;
        }

        // 3. Query OSRM Route API requesting full road geometry and alternative routes
        //    so we can always pick the shortest road-distance route (even against default car profile).
        std::ostringstream url_ss;
        url_ss << std::fixed << std::setprecision(6)
               << base_url << "/route/v1/" << profile << "/"
               << origin_lng << "," << origin_lat << ";"
               << dest_lng << "," << dest_lat
               << "?overview=full&geometries=geojson&alternatives=3&steps=true";

        long http_code = 0;
        std::string curl_err;
        std::string body = httpGet(url_ss.str(), http_code, curl_err);

        if (body.empty()) {
            result.success = false;
            result.route_available = false;
            result.error_code = "OSRM_UNAVAILABLE";
            result.error = "Unable to reach the OSRM routing service"
                         + (curl_err.empty() ? "." : (" (" + curl_err + ")."));
            return result;
        }

        osrm_json::Parser parser(body);
        osrm_json::Value root = parser.parse();

        std::string osrm_code = root.get("code") ? root.get("code")->asString() : "";
        if (osrm_code != "Ok") {
            std::string osrm_msg = root.get("message") ? root.get("message")->asString() : "";
            result.success = false;
            result.route_available = false;
            result.error_code = osrm_code.empty() ? "OSRM_ERROR" : osrm_code;
            if (osrm_code == "NoRoute" || osrm_code == "NoSegment") {
                result.error = "No valid road route is available between the selected source and destination.";
            } else if (!osrm_msg.empty()) {
                result.error = "OSRM routing error: " + osrm_msg;
            } else {
                result.error = "OSRM could not calculate a road route (HTTP " + std::to_string(http_code) + ").";
            }
            return result;
        }

        const auto* routes_val = root.get("routes");
        if (!routes_val || routes_val->type != osrm_json::Value::Type::Array || routes_val->arr.empty()) {
            result.success = false;
            result.route_available = false;
            result.error_code = "NO_ROUTE";
            result.error = "No road routes were returned by OSRM.";
            return result;
        }

        // 4. Pick the route with the SHORTEST road distance across all returned routes
        const osrm_json::Value* best_route = nullptr;
        double min_distance_m = std::numeric_limits<double>::infinity();
        result.alternatives_evaluated = static_cast<int>(routes_val->arr.size());

        for (const auto& candidate : routes_val->arr) {
            const auto* dist_v = candidate.get("distance");
            const auto* geom_v = candidate.get("geometry");
            const auto* coords_v = geom_v ? geom_v->get("coordinates") : nullptr;
            if (!dist_v || !coords_v || coords_v->arr.size() < 2) continue;

            double d_m = dist_v->asNumber(-1.0);
            if (d_m >= 0.0 && d_m < min_distance_m) {
                min_distance_m = d_m;
                best_route = &candidate;
            }
        }

        if (!best_route) {
            result.success = false;
            result.route_available = false;
            result.error_code = "NO_VALID_GEOMETRY";
            result.error = "No valid road geometry found for the requested locations.";
            return result;
        }

        double dist_m = best_route->get("distance") ? best_route->get("distance")->asNumber() : 0.0;
        double dur_s  = best_route->get("duration") ? best_route->get("duration")->asNumber() : 0.0;
        std::string wname = best_route->get("weight_name") ? best_route->get("weight_name")->asString() : "";

        // Extract road summary from legs[0].summary
        std::string road_summary;
        const auto* legs_v = best_route->get("legs");
        if (legs_v && legs_v->type == osrm_json::Value::Type::Array && !legs_v->arr.empty()) {
            const auto* sum_v = legs_v->arr[0].get("summary");
            if (sum_v) road_summary = sum_v->asString();
        }

        // Extract GeoJSON coordinates ([lng, lat]) -> store as {lat, lng} for Leaflet
        const auto* coords_v = best_route->get("geometry")->get("coordinates");
        result.path_points.reserve(coords_v->arr.size());
        for (const auto& pt : coords_v->arr) {
            if (pt.type == osrm_json::Value::Type::Array && pt.arr.size() >= 2) {
                double lng = pt.arr[0].asNumber();
                double lat = pt.arr[1].asNumber();
                if (isValidCoord(lat, lng)) {
                    result.path_points.emplace_back(lat, lng);
                }
            }
        }

        if (result.path_points.size() < 2) {
            result.success = false;
            result.route_available = false;
            result.error_code = "NO_VALID_GEOMETRY";
            result.error = "OSRM returned insufficient road coordinates.";
            return result;
        }

        result.success = true;
        result.route_available = true;
        result.weight_name = wname;
        result.distance_meters = std::round(dist_m * 10.0) / 10.0;
        result.distance_km = std::round((dist_m / 1000.0) * 100.0) / 100.0;
        result.duration_seconds = std::round(dur_s * 10.0) / 10.0;
        result.duration_mins = std::max(1, static_cast<int>(std::round(dur_s / 60.0)));
        result.summary = road_summary.empty()
            ? "OSRM Shortest Road-Distance Route"
            : ("Via " + road_summary);

        return result;
    }
};
