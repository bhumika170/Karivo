#include <iostream>
#include <string>
#include <vector>
#include <memory>
#include <chrono>
#include <fstream>
#include "../include/crow.h"
#include "../include/database/Database.h"
#include "../include/models/User.h"
#include "../include/models/Donation.h"
#include "../include/services/AuthService.h"
#include "../include/services/GoogleAuthService.h"
#include "../include/services/OsrmRoutingService.h"
#include "../include/dsa/Allocator.h"

inline std::pair<double, double> resolveNashikCoordinates(const std::string& location, double defLat = 20.0110, double defLng = 73.7915) {
    std::string lower;
    lower.reserve(location.size());
    for (char c : location) lower.push_back(std::tolower(c));

    if (lower.find("gangapur") != std::string::npos) return {20.0125, 73.7550};
    if (lower.find("panchavati") != std::string::npos) return {20.0110, 73.7915};
    if (lower.find("college") != std::string::npos) return {20.0063, 73.7629};
    if (lower.find("cbs") != std::string::npos || lower.find("central") != std::string::npos) return {19.9965, 73.7850};
    if (lower.find("nashik road") != std::string::npos || lower.find("nasik road") != std::string::npos) return {19.9535, 73.8340};
    if (lower.find("indira") != std::string::npos) return {19.9650, 73.7780};
    if (lower.find("cidco") != std::string::npos) return {19.9750, 73.7580};
    if (lower.find("satpur") != std::string::npos) return {20.0050, 73.7250};
    if (lower.find("ambad") != std::string::npos) return {19.9550, 73.7350};
    if (lower.find("mahatma") != std::string::npos) return {20.0010, 73.7500};
    if (lower.find("govind") != std::string::npos) return {19.9820, 73.7700};
    if (lower.find("dwarka") != std::string::npos) return {19.9910, 73.7980};

    // If default coordinates are within Nashik bounds (19.8 to 20.2, 73.6 to 73.9), keep them
    if (defLat >= 19.8 && defLat <= 20.2 && defLng >= 73.6 && defLng <= 73.9) {
        return {defLat, defLng};
    }
    return {20.0110, 73.7915}; // Default: Panchavati, Nashik
}

inline void runSchemaMigrations() {
    auto& db = Database::instance();
    auto runSafe = [&](const std::string& sql, const std::string& desc) {
        try {
            db.exec(sql);
            std::cout << "[Migration] " << desc << " applied successfully.\n";
        } catch (const std::exception& e) {
            std::cerr << "[Migration Note] " << desc << ": " << e.what() << "\n";
        }
    };

    // 1. Expand category, unit, and food_type in donations to support items (Clothes, Furniture, Essentials)
    runSafe("ALTER TABLE donations MODIFY COLUMN category VARCHAR(64) NOT NULL DEFAULT 'Cooked Food'", "donations.category to VARCHAR");
    runSafe("ALTER TABLE donations MODIFY COLUMN unit VARCHAR(32) NOT NULL DEFAULT 'Pieces'", "donations.unit to VARCHAR");
    runSafe("ALTER TABLE donations MODIFY COLUMN food_type VARCHAR(32) NOT NULL DEFAULT 'N/A'", "donations.food_type to VARCHAR");
    runSafe("ALTER TABLE donations MODIFY COLUMN prep_time VARCHAR(64) DEFAULT 'N/A'", "donations.prep_time to VARCHAR");

    // 2. Expand category and unit in ngo_requests
    runSafe("ALTER TABLE ngo_requests MODIFY COLUMN category VARCHAR(64) NOT NULL DEFAULT 'Cooked Food'", "ngo_requests.category to VARCHAR");
    runSafe("ALTER TABLE ngo_requests MODIFY COLUMN unit VARCHAR(32) NOT NULL DEFAULT 'Pieces'", "ngo_requests.unit to VARCHAR");

    // 3. Ensure bhumikajadhav1705@gmail.com is administrator
    runSafe("UPDATE users SET role = 'admin', verification_status = 'VERIFIED' WHERE email = 'bhumikajadhav1705@gmail.com'", "Admin verification for bhumikajadhav1705@gmail.com");

    // 4. Remove dummy sample development data
    runSafe("DELETE FROM delivery_assignments WHERE allocation_id IN (SELECT id FROM allocations WHERE donation_id IN (SELECT id FROM donations WHERE food_title IN ('Fresh Misal & Pav', 'Fresh Bread Loaves', 'Rice (5 kg bags)')))", "Clean sample delivery assignments");
    runSafe("DELETE FROM allocations WHERE donation_id IN (SELECT id FROM donations WHERE food_title IN ('Fresh Misal & Pav', 'Fresh Bread Loaves', 'Rice (5 kg bags)'))", "Clean sample allocations");
    runSafe("DELETE FROM donation_status_history WHERE donation_id IN (SELECT id FROM donations WHERE food_title IN ('Fresh Misal & Pav', 'Fresh Bread Loaves', 'Rice (5 kg bags)'))", "Clean sample donation status history");
    runSafe("DELETE FROM donations WHERE food_title IN ('Fresh Misal & Pav', 'Fresh Bread Loaves', 'Rice (5 kg bags)') OR donor_id IN (SELECT id FROM users WHERE email IN ('demo.donor@example.com', 'admin@foodshare.local', 'new.donor@example.com', 'demo.ngo@example.com'))", "Clean sample donations");
    runSafe("DELETE FROM ngo_requests WHERE ngo_id IN (SELECT id FROM users WHERE email IN ('demo.ngo@example.com', 'demo.donor@example.com'))", "Clean sample ngo requests");
    runSafe("DELETE FROM donor_profiles WHERE user_id IN (SELECT id FROM users WHERE email IN ('demo.donor@example.com', 'new.donor@example.com', 'admin@foodshare.local'))", "Clean sample donor profiles");
    runSafe("DELETE FROM ngo_profiles WHERE user_id IN (SELECT id FROM users WHERE email IN ('demo.ngo@example.com'))", "Clean sample ngo profiles");
    runSafe("DELETE FROM audit_logs WHERE action = 'SAMPLE_DATA_SEEDED' OR user_id IN (SELECT id FROM users WHERE email IN ('demo.donor@example.com', 'demo.ngo@example.com', 'admin@foodshare.local', 'new.donor@example.com'))", "Clean sample audit logs");
    runSafe("DELETE FROM users WHERE email IN ('demo.donor@example.com', 'demo.ngo@example.com', 'admin@foodshare.local', 'new.donor@example.com')", "Clean sample users");

    // 5. Migrate any remaining Bangalore defaults in database to Nashik, Maharashtra
    runSafe("UPDATE ngo_profiles SET address = 'Panchavati, Nashik, Maharashtra 422003', latitude = 20.0110, longitude = 73.7915 WHERE latitude IS NULL OR latitude < 19.0 OR address LIKE '%Bengaluru%' OR address LIKE '%Bangalore%'", "Migrate ngo_profiles to Nashik");
    runSafe("UPDATE ngo_requests SET location = 'Panchavati, Nashik, Maharashtra', latitude = 20.0110, longitude = 73.7915 WHERE latitude IS NULL OR latitude < 19.0 OR location LIKE '%Bengaluru%' OR location LIKE '%Bangalore%'", "Migrate ngo_requests to Nashik");
    runSafe("UPDATE donations SET pickup_location = 'College Road, Nashik, Maharashtra', pickup_latitude = 20.0063, pickup_longitude = 73.7629 WHERE pickup_latitude IS NULL OR pickup_latitude < 19.0 OR pickup_location LIKE '%Bengaluru%' OR pickup_location LIKE '%Bangalore%'", "Migrate donations to Nashik");
    runSafe("UPDATE allocations SET distance_km = 4.2 WHERE distance_km > 50.0", "Recalculate inter-city distances to Nashik intra-city");
}

inline void loadEnvFile() {
    std::vector<std::string> candidates = {
        ".env",
        "backend/.env",
        "../.env",
        "frontend/.env",
        "../frontend/.env"
    };

    for (const auto& path : candidates) {
        std::ifstream file(path);
        if (!file.is_open()) continue;

        std::string line;
        while (std::getline(file, line)) {
            size_t start = line.find_first_not_of(" \t\r\n");
            if (start == std::string::npos || line[start] == '#') continue;

            size_t eq = line.find('=', start);
            if (eq == std::string::npos) continue;

            std::string key = line.substr(start, eq - start);
            std::string val = line.substr(eq + 1);

            size_t k_end = key.find_last_not_of(" \t\r\n");
            if (k_end != std::string::npos) key = key.substr(0, k_end + 1);

            size_t v_start = val.find_first_not_of(" \t\r\n");
            if (v_start != std::string::npos) val = val.substr(v_start);
            else val = "";
            size_t v_end = val.find_last_not_of(" \t\r\n");
            if (v_end != std::string::npos) val = val.substr(0, v_end + 1);

            if (val.size() >= 2 && ((val.front() == '"' && val.back() == '"') || (val.front() == '\'' && val.back() == '\''))) {
                val = val.substr(1, val.size() - 2);
            }

            if (!val.empty()) {
                setenv(key.c_str(), val.c_str(), 1);
            } else if (std::getenv(key.c_str()) == nullptr) {
                setenv(key.c_str(), "", 1);
            }
        }
        std::cout << "[Config] Loaded configuration from " << path << "\n";
    }
}

inline int authenticate(const crow::request& req, std::string* role_out = nullptr, std::string* status_out = nullptr) {
    std::string auth = req.get_header_value("Authorization");
    if (auth.rfind("Bearer ", 0) != 0) return -1;
    std::string token = auth.substr(7);
    int uid = AuthService::instance().verifyToken(token);
    if (uid > 0) {
        auto u = AuthService::instance().findById(uid);
        if (u) {
            if (role_out) *role_out = u->role;
            if (status_out) *status_out = u->verification_status;
        }
    }
    return uid;
}

void seedSystemUsers() {
    auto& db = Database::instance();
    auto ensureUser = [&](const std::string& email, const std::string& pass, const std::string& name, const std::string& role, const std::string& org, const std::string& address, double lat, double lng) {
        std::string hashed = AuthService::instance().hashPassword(pass);
        auto u = AuthService::instance().findByEmail(email);
        int uid = 0;
        if (!u) {
            std::string q = "INSERT INTO users (email, password_hash, full_name, role, verification_status, profile_complete, has_seen_story) VALUES ('"
                + db.escape(email) + "', '" + db.escape(hashed) + "', '" + db.escape(name) + "', '" + db.escape(role) + "', 'VERIFIED', TRUE, TRUE)";
            db.exec(q);
            auto inserted = AuthService::instance().findByEmail(email);
            if (inserted) uid = inserted->id;
        } else {
            uid = u->id;
            std::string q = "UPDATE users SET password_hash = '" + db.escape(hashed) + "', role = '" + db.escape(role)
                + "', verification_status = 'VERIFIED', profile_complete = TRUE, has_seen_story = TRUE WHERE id = " + std::to_string(uid);
            db.exec(q);
        }

        if (uid > 0) {
            if (role == "donor") {
                std::string q = "INSERT INTO donor_profiles (user_id, organization_name, organization_type, contact_number, address, latitude, longitude, verification_status) VALUES ("
                    + std::to_string(uid) + ", '" + db.escape(org) + "', 'Restaurant', '+91 9876543001', '" + db.escape(address) + "', " + std::to_string(lat) + ", " + std::to_string(lng) + ", 'VERIFIED') "
                    + "ON DUPLICATE KEY UPDATE organization_name = '" + db.escape(org) + "', address = '" + db.escape(address) + "', latitude = " + std::to_string(lat) + ", longitude = " + std::to_string(lng) + ", verification_status = 'VERIFIED'";
                db.exec(q);
            } else if (role == "ngo") {
                std::string q = "INSERT INTO ngo_profiles (user_id, organization_name, organization_type, contact_number, address, latitude, longitude, verification_status) VALUES ("
                    + std::to_string(uid) + ", '" + db.escape(org) + "', 'NGO', '+91 9876543002', '" + db.escape(address) + "', " + std::to_string(lat) + ", " + std::to_string(lng) + ", 'VERIFIED') "
                    + "ON DUPLICATE KEY UPDATE organization_name = '" + db.escape(org) + "', address = '" + db.escape(address) + "', latitude = " + std::to_string(lat) + ", longitude = " + std::to_string(lng) + ", verification_status = 'VERIFIED'";
                db.exec(q);
            }
        }
    };

    try {
        ensureUser("bhumikajadhav1705@gmail.com", "admin123", "Bhumika Jadhav (Administrator)", "admin", "FoodShare HQ", "FoodShare Operations HQ, CBS Circle, Nashik, Maharashtra", 19.9975, 73.7898);
        std::cout << "[Auth] System Administrator ready: bhumikajadhav1705@gmail.com\n";
    } catch (const std::exception& e) {
        std::cerr << "[Auth Warning] Could not ensure system administrator: " << e.what() << "\n";
    }
}

inline bool ensureDatabaseConnected(std::string* err_out = nullptr) {
    if (Database::instance().conn()) return true;
    loadEnvFile();
    const char* db_host = std::getenv("DB_HOST") ? std::getenv("DB_HOST") : "127.0.0.1";
    const char* db_user = std::getenv("DB_USER") ? std::getenv("DB_USER") : "root";
    const char* db_pass = std::getenv("DB_PASSWORD") ? std::getenv("DB_PASSWORD") : "";
    const char* db_name = std::getenv("DB_NAME") ? std::getenv("DB_NAME") : "foodshare";
    unsigned int db_port = std::getenv("DB_PORT") ? std::stoi(std::getenv("DB_PORT")) : 3306;

    try {
        Database::instance().connect(db_host, db_user, db_pass, db_name, db_port);
        runSchemaMigrations();
        seedSystemUsers();
        return true;
    } catch (const std::exception& e) {
        if (err_out) *err_out = e.what();
        std::cerr << "[DB Reconnect Warning] " << e.what() << "\n";
        return false;
    }
}

int main() {
    std::cout << "========================================================\n"
              << " Smart Food Donation & Surplus Distribution Network\n"
              << " C++17 Crow + MySQL + DSA Engine Server\n"
              << "========================================================\n";

    // Automatically load environment variables from backend/.env or root .env
    loadEnvFile();

    const char* db_host = std::getenv("DB_HOST") ? std::getenv("DB_HOST") : "127.0.0.1";
    const char* db_user = std::getenv("DB_USER") ? std::getenv("DB_USER") : "root";
    const char* db_pass = std::getenv("DB_PASSWORD") ? std::getenv("DB_PASSWORD") : "";
    const char* db_name = std::getenv("DB_NAME") ? std::getenv("DB_NAME") : "foodshare";
    unsigned int db_port = std::getenv("DB_PORT") ? std::stoi(std::getenv("DB_PORT")) : 3306;

    try {
        Database::instance().connect(db_host, db_user, db_pass, db_name, db_port);
        runSchemaMigrations();
        seedSystemUsers();
    } catch (const std::exception& e) {
        std::cerr << "\n========================================================\n"
                  << "[DATABASE ERROR] MySQL connection failed: " << e.what() << "\n"
                  << "  Host: " << db_host << ":" << db_port << " | User: '" << db_user << "'\n"
                  << "  To configure MySQL password without passing it in terminal:\n"
                  << "  Add DB_PASSWORD=your_password into backend/.env\n"
                  << "  Or start with: DB_PASSWORD=your_password ./server\n"
                  << "========================================================\n\n";
    }

    crow::SimpleApp app;

    // ─── Health / Ping ────────────────────────────────────────────────────────
    CROW_ROUTE(app, "/api/health").methods(crow::HTTPMethod::GET)([](const crow::request&) -> crow::response {
        crow::json::wvalue res;
        res["status"] = "healthy";
        res["service"] = "FoodShare C++ DSA Engine";
        res["version"] = "1.0.0";
        return crow::response(200, res);
    });

    // ─── Auth: Register ───────────────────────────────────────────────────────
    CROW_ROUTE(app, "/api/auth/register").methods(crow::HTTPMethod::POST)([](const crow::request& req) -> crow::response {
        std::string db_err;
        if (!ensureDatabaseConnected(&db_err)) {
            crow::json::wvalue err;
            err["error"] = "MySQL error: " + (db_err.empty() ? "Database unavailable" : db_err)
                         + ". Please verify DB_PASSWORD in .env or backend/.env and ensure MySQL is running.";
            return crow::response(503, err);
        }

        auto data = crow::json::parse_flat(req.body);
        std::string email = data["email"];
        std::string pass  = data["password"];
        std::string name  = data["full_name"];
        std::string role  = data["role"].empty() ? "donor" : data["role"];

        if (role == "admin") {
            crow::json::wvalue err;
            err["error"] = "Administrator role cannot be self-registered.";
            return crow::response(403, err);
        }

        if (email.empty() || pass.empty() || name.empty()) {
            crow::json::wvalue err;
            err["error"] = "Email, password, and full name are required.";
            return crow::response(400, err);
        }

        auto existing = AuthService::instance().findByEmail(email);
        if (existing) {
            crow::json::wvalue err;
            err["error"] = "An account with this email address already exists.";
            return crow::response(409, err);
        }

        try {
            User u = AuthService::instance().createUser(email, pass, name, role);

            auto& db = Database::instance();
            if (role == "donor") {
                std::string org = data["organization_name"].empty() ? name : data["organization_name"];
                std::string org_type = data["organization_type"].empty() ? "Restaurant" : data["organization_type"];
                std::string phone = data["contact_number"];
                db.exec("INSERT INTO donor_profiles (user_id, organization_name, organization_type, contact_number, address) VALUES ("
                        + std::to_string(u.id) + ", '" + db.escape(org) + "', '" + db.escape(org_type) + "', '" + db.escape(phone) + "', '')");
            } else if (role == "ngo") {
                std::string org = data["organization_name"].empty() ? name : data["organization_name"];
                std::string org_type = data["organization_type"].empty() ? "NGO" : data["organization_type"];
                std::string phone = data["contact_number"];
                db.exec("INSERT INTO ngo_profiles (user_id, organization_name, organization_type, contact_number, address) VALUES ("
                        + std::to_string(u.id) + ", '" + db.escape(org) + "', '" + db.escape(org_type) + "', '" + db.escape(phone) + "', '')");
            }

            std::string token = AuthService::instance().generateToken(u.id, u.role);

            crow::json::wvalue res;
            res["success"] = true;
            res["data"]["token"] = token;
            res["data"]["user"]["id"] = u.id;
            res["data"]["user"]["email"] = u.email;
            res["data"]["user"]["full_name"] = u.full_name;
            res["data"]["user"]["role"] = u.role;
            res["data"]["user"]["verification_status"] = u.verification_status;
            res["data"]["user"]["profile_complete"] = u.profile_complete;
            res["data"]["user"]["has_seen_story"] = u.has_seen_story;
            return crow::response(201, res);
        } catch (const std::exception& e) {
            crow::json::wvalue err;
            err["error"] = std::string("Registration error: ") + e.what();
            return crow::response(500, err);
        }
    });

    // ─── Auth: Login ──────────────────────────────────────────────────────────
    CROW_ROUTE(app, "/api/auth/login").methods(crow::HTTPMethod::POST)([](const crow::request& req) -> crow::response {
        std::string db_err;
        if (!ensureDatabaseConnected(&db_err)) {
            crow::json::wvalue err;
            err["error"] = "MySQL error: " + (db_err.empty() ? "Database unavailable" : db_err)
                         + ". Please verify DB_PASSWORD in .env or backend/.env and ensure MySQL is running.";
            return crow::response(503, err);
        }

        auto data = crow::json::parse_flat(req.body);
        std::string email = data["email"];
        std::string pass  = data["password"];

        if (email.empty() || pass.empty()) {
            crow::json::wvalue err;
            err["error"] = "Email and password are required.";
            return crow::response(400, err);
        }

        auto u = AuthService::instance().findByEmail(email);
        if (!u || !AuthService::instance().verifyPassword(pass, u->password_hash)) {
            crow::json::wvalue err;
            err["error"] = "Invalid email or password.";
            return crow::response(401, err);
        }

        std::string token = AuthService::instance().generateToken(u->id, u->role);

        crow::json::wvalue res;
        res["success"] = true;
        res["data"]["token"] = token;
        res["data"]["user"]["id"] = u->id;
        res["data"]["user"]["email"] = u->email;
        res["data"]["user"]["full_name"] = u->full_name;
        res["data"]["user"]["role"] = u->role;
        res["data"]["user"]["verification_status"] = u->verification_status;
        res["data"]["user"]["profile_complete"] = u->profile_complete;
        res["data"]["user"]["has_seen_story"] = u->has_seen_story;
        return crow::response(200, res);
    });

    // ─── Auth: Google Sign-In (Existing Users Only) ──────────────────────────
    CROW_ROUTE(app, "/api/auth/google").methods(crow::HTTPMethod::POST)([](const crow::request& req) -> crow::response {
        std::string db_err;
        if (!ensureDatabaseConnected(&db_err)) {
            crow::json::wvalue err;
            err["error"] = "MySQL error: " + (db_err.empty() ? "Database unavailable" : db_err)
                         + ". Please verify DB_PASSWORD in .env or backend/.env and ensure MySQL is running.";
            return crow::response(503, err);
        }

        auto data = crow::json::parse_flat(req.body);
        std::string credential = data["credential"];
        std::string required_role = data["required_role"];

        if (credential.empty()) {
            crow::json::wvalue err;
            err["error"] = "Missing Google identity credential.";
            return crow::response(400, err);
        }

        std::string expected_client_id = std::getenv("GOOGLE_CLIENT_ID") ? std::getenv("GOOGLE_CLIENT_ID") : "";
        if (expected_client_id.empty() && std::getenv("VITE_GOOGLE_CLIENT_ID")) {
            expected_client_id = std::getenv("VITE_GOOGLE_CLIENT_ID");
        }
        if (expected_client_id.empty()) {
            expected_client_id = "541124182486-a9phj3hjgeh9lv2g1r1ss4gqilp3qs7u.apps.googleusercontent.com";
        }

        // Verify the Google ID Token or Access Token using Google's supported verification endpoint
        auto googleUser = GoogleAuthService::verifyToken(credential, expected_client_id);
        if (!googleUser.valid) {
            std::cerr << "[GoogleAuth Error] Token verification failed: " << googleUser.error << "\n";
            crow::json::wvalue err;
            err["error"] = "Google authentication failed: " + googleUser.error;
            return crow::response(401, err);
        }

        std::string sub = googleUser.sub;
        std::string email = googleUser.email;
        std::string name  = googleUser.name;

        try {
            auto& db = Database::instance();
            auto existing = AuthService::instance().findByGoogleSub(sub);
            if (!existing) {
                existing = AuthService::instance().findByEmail(email);
                if (existing) {
                    db.exec("UPDATE users SET google_sub = '" + db.escape(sub) + "' WHERE id = " + std::to_string(existing->id));
                }
            }

            // Designated platform administrator: bhumikajadhav1705@gmail.com
            if (email == "bhumikajadhav1705@gmail.com") {
                if (!existing) {
                    db.exec("INSERT INTO users (email, password_hash, full_name, role, verification_status, profile_complete, has_seen_story, google_sub) VALUES ('"
                        + db.escape(email) + "', 'oauth_google', '" + db.escape(name.empty() ? "Bhumika Jadhav" : name) + "', 'admin', 'VERIFIED', TRUE, TRUE, '" + db.escape(sub) + "')");
                    existing = AuthService::instance().findByEmail(email);
                } else {
                    db.exec("UPDATE users SET role = 'admin', verification_status = 'VERIFIED', google_sub = '" + db.escape(sub) + "' WHERE id = " + std::to_string(existing->id));
                    existing->role = "admin";
                    existing->verification_status = "VERIFIED";
                }
            }

            // If account does NOT exist, DO NOT automatically create it!
            if (!existing) {
                crow::json::wvalue res;
                res["success"] = false;
                res["not_found"] = true;
                res["error"] = "Account not found. Please create an account first.";
                res["google_user"]["sub"] = sub;
                res["google_user"]["email"] = email;
                res["google_user"]["name"] = name;
                return crow::response(404, res);
            }

            User u = *existing;
            if (u.verification_status == "REJECTED" || u.verification_status == "SUSPENDED") {
                crow::json::wvalue err;
                err["error"] = "Your account has been " + u.verification_status + " by an administrator.";
                return crow::response(403, err);
            }

            // If a specific role was requested via Quick Role Sign-in, check if it matches
            if (!required_role.empty() && u.role != required_role) {
                // If requested role is admin and account is not admin, deny
                if (required_role == "admin" && u.role != "admin") {
                    crow::json::wvalue err;
                    err["error"] = "Account found, but does not have administrator privileges.";
                    return crow::response(403, err);
                }
            }

            std::string token = AuthService::instance().generateToken(u.id, u.role);

            crow::json::wvalue res;
            res["success"] = true;
            res["data"]["token"] = token;
            res["data"]["user"]["id"] = u.id;
            res["data"]["user"]["email"] = u.email;
            res["data"]["user"]["full_name"] = u.full_name;
            res["data"]["user"]["role"] = u.role;
            res["data"]["user"]["verification_status"] = u.verification_status;
            res["data"]["user"]["profile_complete"] = u.profile_complete;
            res["data"]["user"]["has_seen_story"] = u.has_seen_story;
            return crow::response(200, res);
        } catch (const std::exception& e) {
            crow::json::wvalue err;
            err["error"] = std::string("Database error during Google sign-in: ") + e.what();
            return crow::response(500, err);
        }
    });

    // ─── Auth: Google Pre-Registration Check ──────────────────────────────────
    CROW_ROUTE(app, "/api/auth/google/check").methods(crow::HTTPMethod::POST)([](const crow::request& req) -> crow::response {
        std::string db_err;
        if (!ensureDatabaseConnected(&db_err)) {
            crow::json::wvalue err;
            err["error"] = "MySQL error: " + (db_err.empty() ? "Database unavailable" : db_err);
            return crow::response(503, err);
        }

        auto data = crow::json::parse_flat(req.body);
        std::string credential = data["credential"];
        if (credential.empty()) {
            crow::json::wvalue err;
            err["error"] = "Missing Google identity credential.";
            return crow::response(400, err);
        }

        std::string expected_client_id = std::getenv("GOOGLE_CLIENT_ID") ? std::getenv("GOOGLE_CLIENT_ID") : "";
        if (expected_client_id.empty() && std::getenv("VITE_GOOGLE_CLIENT_ID")) {
            expected_client_id = std::getenv("VITE_GOOGLE_CLIENT_ID");
        }
        if (expected_client_id.empty()) {
            expected_client_id = "541124182486-a9phj3hjgeh9lv2g1r1ss4gqilp3qs7u.apps.googleusercontent.com";
        }

        auto googleUser = GoogleAuthService::verifyToken(credential, expected_client_id);
        if (!googleUser.valid) {
            crow::json::wvalue err;
            err["error"] = "Google authentication failed: " + googleUser.error;
            return crow::response(401, err);
        }

        auto existing = AuthService::instance().findByGoogleSub(googleUser.sub);
        if (!existing) {
            existing = AuthService::instance().findByEmail(googleUser.email);
        }

        if (existing) {
            crow::json::wvalue err;
            err["success"] = false;
            err["already_registered"] = true;
            err["error"] = "An account with this Google account already exists. Please log in instead.";
            return crow::response(409, err);
        }

        crow::json::wvalue res;
        res["success"] = true;
        res["can_register"] = true;
        res["google_user"]["sub"] = googleUser.sub;
        res["google_user"]["email"] = googleUser.email;
        res["google_user"]["name"] = googleUser.name;
        return crow::response(200, res);
    });

    // ─── Auth: Google Complete Registration ───────────────────────────────────
    CROW_ROUTE(app, "/api/auth/google/register").methods(crow::HTTPMethod::POST)([](const crow::request& req) -> crow::response {
        std::string db_err;
        if (!ensureDatabaseConnected(&db_err)) {
            crow::json::wvalue err;
            err["error"] = "MySQL error: " + (db_err.empty() ? "Database unavailable" : db_err);
            return crow::response(503, err);
        }

        auto data = crow::json::parse_flat(req.body);
        std::string credential = data["credential"];
        std::string role       = data["role"].empty() ? "donor" : data["role"];
        std::string org_name   = data["organization_name"];
        std::string org_type   = data["organization_type"].empty() ? (role == "ngo" ? "NGO" : "Restaurant") : data["organization_type"];
        std::string phone      = data["contact_number"];
        std::string address    = data["address"].empty() ? "College Road, Nashik, Maharashtra" : data["address"];
        double lat             = data["latitude"].empty() ? 20.0063 : std::stod(data["latitude"]);
        double lng             = data["longitude"].empty() ? 73.7629 : std::stod(data["longitude"]);

        if (role == "admin") {
            crow::json::wvalue err;
            err["error"] = "Administrator role cannot be self-registered.";
            return crow::response(403, err);
        }

        if (credential.empty()) {
            crow::json::wvalue err;
            err["error"] = "Missing Google identity credential.";
            return crow::response(400, err);
        }

        if (org_name.empty() || phone.empty()) {
            crow::json::wvalue err;
            err["error"] = "Organization name and contact number are required.";
            return crow::response(400, err);
        }

        std::string expected_client_id = std::getenv("GOOGLE_CLIENT_ID") ? std::getenv("GOOGLE_CLIENT_ID") : "";
        if (expected_client_id.empty() && std::getenv("VITE_GOOGLE_CLIENT_ID")) {
            expected_client_id = std::getenv("VITE_GOOGLE_CLIENT_ID");
        }
        if (expected_client_id.empty()) {
            expected_client_id = "541124182486-a9phj3hjgeh9lv2g1r1ss4gqilp3qs7u.apps.googleusercontent.com";
        }

        auto googleUser = GoogleAuthService::verifyToken(credential, expected_client_id);
        if (!googleUser.valid) {
            crow::json::wvalue err;
            err["error"] = "Google authentication failed: " + googleUser.error;
            return crow::response(401, err);
        }

        std::string sub   = googleUser.sub;
        std::string email = googleUser.email;
        std::string name  = !data["full_name"].empty() ? data["full_name"] : googleUser.name;

        try {
            auto& db = Database::instance();
            auto existing = AuthService::instance().findByGoogleSub(sub);
            if (!existing) existing = AuthService::instance().findByEmail(email);

            if (existing) {
                crow::json::wvalue err;
                err["success"] = false;
                err["already_registered"] = true;
                err["error"] = "An account with this Google account already exists. Please log in instead.";
                return crow::response(409, err);
            }

            // Register user with PENDING verification status so Admin must review and approve
            User u = AuthService::instance().createUser(email, "", name, role, sub);
            db.exec("UPDATE users SET verification_status = 'PENDING', profile_complete = TRUE, has_seen_story = TRUE WHERE id = " + std::to_string(u.id));

            if (role == "donor") {
                std::string q = "INSERT INTO donor_profiles (user_id, organization_name, organization_type, contact_number, address, latitude, longitude, verification_status) VALUES ("
                    + std::to_string(u.id) + ", '" + db.escape(org_name) + "', '" + db.escape(org_type) + "', '" + db.escape(phone) + "', '" + db.escape(address) + "', "
                    + std::to_string(lat) + ", " + std::to_string(lng) + ", 'PENDING')";
                db.exec(q);
            } else if (role == "ngo") {
                std::string q = "INSERT INTO ngo_profiles (user_id, organization_name, organization_type, contact_number, address, latitude, longitude, verification_status) VALUES ("
                    + std::to_string(u.id) + ", '" + db.escape(org_name) + "', '" + db.escape(org_type) + "', '" + db.escape(phone) + "', '" + db.escape(address) + "', "
                    + std::to_string(lat) + ", " + std::to_string(lng) + ", 'PENDING')";
                db.exec(q);
            }

            auto freshUser = AuthService::instance().findById(u.id);
            if (freshUser) u = *freshUser;

            std::string token = AuthService::instance().generateToken(u.id, u.role);

            crow::json::wvalue res;
            res["success"] = true;
            res["message"] = "Account registered successfully! Pending administrator verification.";
            res["data"]["token"] = token;
            res["data"]["user"]["id"] = u.id;
            res["data"]["user"]["email"] = u.email;
            res["data"]["user"]["full_name"] = u.full_name;
            res["data"]["user"]["role"] = u.role;
            res["data"]["user"]["verification_status"] = u.verification_status;
            res["data"]["user"]["profile_complete"] = u.profile_complete;
            res["data"]["user"]["has_seen_story"] = u.has_seen_story;
            return crow::response(201, res);
        } catch (const std::exception& e) {
            crow::json::wvalue err;
            err["error"] = std::string("Database error during registration: ") + e.what();
            return crow::response(500, err);
        }
    });

    // ─── Auth: Current User ───────────────────────────────────────────────────
    CROW_ROUTE(app, "/api/auth/me").methods(crow::HTTPMethod::GET)([](const crow::request& req) -> crow::response {
        int uid = authenticate(req);
        if (uid <= 0) {
            crow::json::wvalue err;
            err["error"] = "Unauthenticated session.";
            return crow::response(401, err);
        }

        auto u = AuthService::instance().findById(uid);
        if (!u) {
            crow::json::wvalue err;
            err["error"] = "User account not found.";
            return crow::response(404, err);
        }

        crow::json::wvalue res;
        res["success"] = true;
        res["data"]["id"] = u->id;
        res["data"]["email"] = u->email;
        res["data"]["full_name"] = u->full_name;
        res["data"]["role"] = u->role;
        res["data"]["verification_status"] = u->verification_status;
        res["data"]["profile_complete"] = u->profile_complete;
        res["data"]["has_seen_story"] = u->has_seen_story;

        auto& db = Database::instance();
        if (u->role == "donor") {
            auto* dres = db.query("SELECT organization_type, organization_name FROM donor_profiles WHERE user_id = " + std::to_string(uid) + " LIMIT 1");
            if (dres) {
                MYSQL_ROW row = mysql_fetch_row(dres);
                if (row) {
                    if (row[0]) res["data"]["organization_type"] = row[0];
                    if (row[1]) res["data"]["organization_name"] = row[1];
                }
                mysql_free_result(dres);
            }
        } else if (u->role == "ngo") {
            auto* nres = db.query("SELECT organization_type, organization_name FROM ngo_profiles WHERE user_id = " + std::to_string(uid) + " LIMIT 1");
            if (nres) {
                MYSQL_ROW row = mysql_fetch_row(nres);
                if (row) {
                    if (row[0]) res["data"]["organization_type"] = row[0];
                    if (row[1]) res["data"]["organization_name"] = row[1];
                }
                mysql_free_result(nres);
            }
        }
        return crow::response(200, res);
    });

    // ─── Auth: Mark Cinematic Story as Watched ─────────────────────────────────
    CROW_ROUTE(app, "/api/auth/story-seen").methods(crow::HTTPMethod::POST)([](const crow::request& req) -> crow::response {
        int uid = authenticate(req);
        if (uid <= 0) return crow::response(401, std::string("{\"error\":\"Unauthorized\"}"));

        Database::instance().exec("UPDATE users SET has_seen_story = TRUE WHERE id = " + std::to_string(uid));
        crow::json::wvalue res;
        res["success"] = true;
        return crow::response(200, res);
    });

    // ─── Profile: Update & Complete Onboarding ────────────────────────────────
    CROW_ROUTE(app, "/api/profile").methods(crow::HTTPMethod::PATCH)([](const crow::request& req) -> crow::response {
        int uid = authenticate(req);
        if (uid <= 0) return crow::response(401, std::string("{\"error\":\"Unauthorized\"}"));

        auto data = crow::json::parse_flat(req.body);
        std::string addr = data["address"];
        std::string fssai = data["fssai_license"];
        std::string reg = data["registration_number"];

        auto& db = Database::instance();
        db.exec("UPDATE donor_profiles SET address = '" + db.escape(addr) + "', fssai_license = '" + db.escape(fssai) + "' WHERE user_id = " + std::to_string(uid));
        db.exec("UPDATE ngo_profiles SET address = '" + db.escape(addr) + "', registration_number = '" + db.escape(reg) + "' WHERE user_id = " + std::to_string(uid));
        db.exec("UPDATE users SET profile_complete = TRUE WHERE id = " + std::to_string(uid));

        crow::json::wvalue res;
        res["success"] = true;
        res["message"] = "Profile saved successfully";
        return crow::response(200, res);
    });

    // ─── Routes API: Compute Shortest Road-Distance Route via OSRM ────────────
    CROW_ROUTE(app, "/api/routes/compute").methods(crow::HTTPMethod::GET, crow::HTTPMethod::POST)([](const crow::request& req) -> crow::response {
        double origin_lat = 20.0063; // College Road, Nashik
        double origin_lng = 73.7629;
        double dest_lat   = 20.0110; // Panchavati, Nashik
        double dest_lng   = 73.7915;

        try {
            if (req.params.count("origin_lat")) origin_lat = std::stod(req.params.at("origin_lat"));
            if (req.params.count("origin_lng")) origin_lng = std::stod(req.params.at("origin_lng"));
            if (req.params.count("dest_lat"))   dest_lat   = std::stod(req.params.at("dest_lat"));
            if (req.params.count("dest_lng"))   dest_lng   = std::stod(req.params.at("dest_lng"));

            if (req.method == crow::HTTPMethod::POST && !req.body.empty()) {
                auto data = crow::json::parse_flat(req.body);
                if (!data["origin_lat"].empty()) origin_lat = std::stod(data["origin_lat"]);
                if (!data["origin_lng"].empty()) origin_lng = std::stod(data["origin_lng"]);
                if (!data["dest_lat"].empty())   dest_lat   = std::stod(data["dest_lat"]);
                if (!data["dest_lng"].empty())   dest_lng   = std::stod(data["dest_lng"]);
            }
        } catch (...) {
            crow::json::wvalue err;
            err["success"] = false;
            err["route_available"] = false;
            err["error_code"] = "INVALID_COORDINATES";
            err["error"] = "Malformed numeric coordinates supplied.";
            return crow::response(400, err);
        }

        auto r = OsrmRoutingService::computeShortestRoute(origin_lat, origin_lng, dest_lat, dest_lng);

        crow::json::wvalue res;
        res["success"] = r.success;
        res["route_available"] = r.route_available;
        res["provider"] = r.provider;
        res["osrm_profile"] = r.profile;
        res["routing_strategy"] = r.routing_strategy;
        res["weight_name"] = r.weight_name;
        res["distance_km"] = r.distance_km;
        res["distance_meters"] = r.distance_meters;
        res["duration_mins"] = r.duration_mins;
        res["duration_seconds"] = r.duration_seconds;
        res["straight_line_km"] = r.straight_line_km;
        res["alternatives_evaluated"] = r.alternatives_evaluated;
        res["summary"] = r.summary;

        if (!r.success) {
            res["error"] = r.error;
            res["error_code"] = r.error_code;
            res["waypoints"] = crow::json::wvalue(crow::json::wvalue::Type::Array);
            int code = (r.error_code == "INVALID_COORDINATES") ? 400 : 200;
            return crow::response(code, res);
        }

        res["geometry"]["type"] = "LineString";
        for (size_t i = 0; i < r.path_points.size(); ++i) {
            res["waypoints"][i]["lat"] = r.path_points[i].first;
            res["waypoints"][i]["lng"] = r.path_points[i].second;
            res["geometry"]["coordinates"][i][0] = r.path_points[i].second;
            res["geometry"]["coordinates"][i][1] = r.path_points[i].first;
        }
        return crow::response(200, res);
    });

    // ─── Map: Verified Donation Centres & NGOs for Leaflet Markers ────────────
    CROW_ROUTE(app, "/api/map/centers").methods(crow::HTTPMethod::GET)([](const crow::request&) -> crow::response {
        auto& db = Database::instance();
        crow::json::wvalue out;
        out["success"] = true;

        size_t d_idx = 0;
        auto* d_res = db.query(
            "SELECT dp.user_id, dp.organization_name, dp.organization_type, dp.address, "
            "COALESCE(dp.latitude, 20.0063), COALESCE(dp.longitude, 73.7629) "
            "FROM donor_profiles dp JOIN users u ON u.id = dp.user_id "
            "WHERE u.verification_status = 'VERIFIED' LIMIT 50"
        );
        if (d_res) {
            MYSQL_ROW row;
            while ((row = mysql_fetch_row(d_res))) {
                std::string addr = row[3] ? row[3] : "College Road, Nashik, Maharashtra";
                double lat = row[4] ? std::stod(row[4]) : 20.0063;
                double lng = row[5] ? std::stod(row[5]) : 73.7629;
                if (std::abs(lat) < 0.001 && std::abs(lng) < 0.001) {
                    auto coords = resolveNashikCoordinates(addr, 20.0063, 73.7629);
                    lat = coords.first;
                    lng = coords.second;
                }
                out["donors"][d_idx]["user_id"] = std::stoi(row[0]);
                out["donors"][d_idx]["name"] = row[1] ? row[1] : "";
                out["donors"][d_idx]["organization_type"] = row[2] ? row[2] : "";
                out["donors"][d_idx]["address"] = addr;
                out["donors"][d_idx]["latitude"] = lat;
                out["donors"][d_idx]["longitude"] = lng;
                ++d_idx;
            }
            mysql_free_result(d_res);
        }
        if (d_idx == 0) out["donors"] = crow::json::wvalue(crow::json::wvalue::Type::Array);

        size_t n_idx = 0;
        auto* n_res = db.query(
            "SELECT np.user_id, np.organization_name, np.organization_type, np.address, "
            "COALESCE(np.latitude, 20.0110), COALESCE(np.longitude, 73.7915) "
            "FROM ngo_profiles np JOIN users u ON u.id = np.user_id "
            "WHERE u.verification_status = 'VERIFIED' LIMIT 50"
        );
        if (n_res) {
            MYSQL_ROW row;
            while ((row = mysql_fetch_row(n_res))) {
                std::string addr = row[3] ? row[3] : "Panchavati, Nashik, Maharashtra";
                double lat = row[4] ? std::stod(row[4]) : 20.0110;
                double lng = row[5] ? std::stod(row[5]) : 73.7915;
                if (std::abs(lat) < 0.001 && std::abs(lng) < 0.001) {
                    auto coords = resolveNashikCoordinates(addr, 20.0110, 73.7915);
                    lat = coords.first;
                    lng = coords.second;
                }
                out["ngos"][n_idx]["user_id"] = std::stoi(row[0]);
                out["ngos"][n_idx]["name"] = row[1] ? row[1] : "";
                out["ngos"][n_idx]["organization_type"] = row[2] ? row[2] : "";
                out["ngos"][n_idx]["address"] = addr;
                out["ngos"][n_idx]["latitude"] = lat;
                out["ngos"][n_idx]["longitude"] = lng;
                ++n_idx;
            }
            mysql_free_result(n_res);
        }
        if (n_idx == 0) out["ngos"] = crow::json::wvalue(crow::json::wvalue::Type::Array);

        return crow::response(200, out);
    });

    // ─── Donations: Create (Food or Items) ────────────────────────────────────
    CROW_ROUTE(app, "/api/donations").methods(crow::HTTPMethod::POST)([](const crow::request& req) -> crow::response {
        std::string role, status_val;
        int uid = authenticate(req, &role, &status_val);
        if (uid <= 0) return crow::response(401, std::string("{\"error\":\"Unauthorized\"}"));
        if (role != "donor" && role != "admin") {
            return crow::response(403, std::string("{\"error\":\"Only registered donors can publish food or item donations.\"}"));
        }
        if (status_val != "VERIFIED" && role != "admin") {
            return crow::response(403, std::string("{\"error\":\"Account pending administrator verification. You will be able to post donations once verified by an administrator.\"}"));
        }

        auto data = crow::json::parse_flat(req.body);
        std::string cat   = !data["category"].empty() ? data["category"] : "Cooked Food";
        std::string title = !data["food_title"].empty() ? data["food_title"] : (!data["item_title"].empty() ? data["item_title"] : data["title"]);
        std::string desc  = !data["description"].empty() ? data["description"] : data["item_description"];
        std::string ftype = data["food_type"].empty() ? "N/A" : data["food_type"];
        double qty        = data["quantity"].empty() ? 0.0 : std::stod(data["quantity"]);
        std::string unit  = data["unit"].empty() ? "Pieces" : data["unit"];
        std::string prep  = data["prep_time"].empty() ? "N/A" : data["prep_time"];
        std::string deadl = data["collection_deadline"];
        if (deadl.empty()) {
            auto now = std::chrono::system_clock::now();
            auto in_7_days = now + std::chrono::hours(24 * 7);
            std::time_t tt = std::chrono::system_clock::to_time_t(in_7_days);
            char buf[64];
            std::strftime(buf, sizeof(buf), "%Y-%m-%d %H:%M:%S", std::localtime(&tt));
            deadl = buf;
        }
        // Normalize DATETIME format for MySQL ('YYYY-MM-DD HH:MM:SS')
        if (deadl.find('T') != std::string::npos) {
            std::replace(deadl.begin(), deadl.end(), 'T', ' ');
        }
        if (deadl.size() == 16) {
            deadl += ":00";
        }

        std::string loc   = !data["pickup_location"].empty() ? data["pickup_location"] : "College Road, Nashik, Maharashtra";
        auto resolved     = resolveNashikCoordinates(loc, 20.0063, 73.7629);
        double plat       = resolved.first;
        double plng       = resolved.second;
        if (!data["pickup_latitude"].empty() && !data["pickup_longitude"].empty()) {
            try {
                double parsed_lat = std::stod(data["pickup_latitude"]);
                double parsed_lng = std::stod(data["pickup_longitude"]);
                if (std::isfinite(parsed_lat) && std::isfinite(parsed_lng) &&
                    parsed_lat >= -90.0 && parsed_lat <= 90.0 &&
                    parsed_lng >= -180.0 && parsed_lng <= 180.0 &&
                    !(std::abs(parsed_lat) < 0.001 && std::abs(parsed_lng) < 0.001)) {
                    plat = parsed_lat;
                    plng = parsed_lng;
                }
            } catch (...) {}
        }
        std::string deliv = data["delivery_preference"].empty() ? "Volunteer Pickup" : data["delivery_preference"];
        std::string notes = data["additional_notes"];

        if (title.empty() || qty <= 0.0 || loc.empty()) {
            return crow::response(400, std::string("{\"error\":\"Title, positive quantity, and pickup location are required.\"}"));
        }

        auto& db = Database::instance();
        std::string status = "AVAILABLE";

        std::string sql = "INSERT INTO donations (donor_id, category, food_title, description, food_type, quantity, "
                          "quantity_remaining, unit, prep_time, collection_deadline, pickup_location, pickup_latitude, pickup_longitude, "
                          "delivery_preference, additional_notes, status) VALUES ("
                          + std::to_string(uid) + ", '"
                          + db.escape(cat) + "', '"
                          + db.escape(title) + "', '"
                          + db.escape(desc) + "', '"
                          + db.escape(ftype) + "', "
                          + std::to_string(qty) + ", "
                          + std::to_string(qty) + ", '"
                          + db.escape(unit) + "', '"
                          + db.escape(prep) + "', '"
                          + db.escape(deadl) + "', '"
                          + db.escape(loc) + "', "
                          + std::to_string(plat) + ", "
                          + std::to_string(plng) + ", '"
                          + db.escape(deliv) + "', '"
                          + db.escape(notes) + "', '"
                          + status + "')";
        try {
            db.exec(sql);
            long long did = db.lastInsertId();
            crow::json::wvalue res;
            res["success"] = true;
            res["data"]["id"] = did;
            res["data"]["message"] = "Donation published successfully.";
            return crow::response(201, res);
        } catch (const std::exception& e) {
            std::string err_str = e.what();
            if (err_str.find("category") != std::string::npos ||
                err_str.find("Data truncated") != std::string::npos ||
                err_str.find("unit") != std::string::npos) {
                try {
                    db.exec("ALTER TABLE donations MODIFY COLUMN category VARCHAR(64) NOT NULL DEFAULT 'Cooked Food'");
                    db.exec("ALTER TABLE donations MODIFY COLUMN unit VARCHAR(32) NOT NULL DEFAULT 'Pieces'");
                    db.exec("ALTER TABLE donations MODIFY COLUMN food_type VARCHAR(32) NOT NULL DEFAULT 'N/A'");
                    db.exec(sql);
                    long long did = db.lastInsertId();
                    crow::json::wvalue res;
                    res["success"] = true;
                    res["data"]["id"] = did;
                    res["data"]["message"] = "Donation published successfully.";
                    return crow::response(201, res);
                } catch (const std::exception& retry_ex) {
                    return crow::response(500, std::string("{\"error\":\"") + retry_ex.what() + "\"}");
                }
            }
            return crow::response(500, std::string("{\"error\":\"") + e.what() + "\"}");
        }
    });

    // ─── Donations: List Public Available ─────────────────────────────────────
    CROW_ROUTE(app, "/api/donations").methods(crow::HTTPMethod::GET)([](const crow::request& req) -> crow::response {
        std::string role, status_val;
        int uid = authenticate(req, &role, &status_val);
        if (uid > 0 && role != "admin" && status_val != "VERIFIED") {
            crow::json::wvalue out;
            out["success"] = false;
            out["error"] = "Account pending administrator verification. You will be able to view and book orders once approved by an administrator.";
            out["data"] = crow::json::wvalue(crow::json::wvalue::Type::Array);
            return crow::response(200, out);
        }

        auto& db = Database::instance();
        std::string q = "SELECT id, category, food_title, description, food_type, quantity, quantity_remaining, "
                        "unit, prep_time, collection_deadline, pickup_location, delivery_preference, status, created_at, "
                        "COALESCE(pickup_latitude, 20.0063), COALESCE(pickup_longitude, 73.7629) "
                        "FROM donations WHERE status = 'AVAILABLE' AND collection_deadline > NOW() ORDER BY collection_deadline ASC LIMIT 50";
        auto* res = db.query(q);
        crow::json::wvalue out;
        out["success"] = true;
        size_t idx = 0;
        if (res) {
            MYSQL_ROW row;
            while ((row = mysql_fetch_row(res))) {
                std::string p_loc = row[10] ? row[10] : "";
                double p_lat = row[14] ? std::stod(row[14]) : 20.0063;
                double p_lng = row[15] ? std::stod(row[15]) : 73.7629;
                if (std::abs(p_lat) < 0.001 && std::abs(p_lng) < 0.001) {
                    auto coords = resolveNashikCoordinates(p_loc, 20.0063, 73.7629);
                    p_lat = coords.first;
                    p_lng = coords.second;
                }
                out["data"][idx]["id"] = std::stoi(row[0]);
                out["data"][idx]["category"] = row[1] ? row[1] : "";
                out["data"][idx]["food_title"] = row[2] ? row[2] : "";
                out["data"][idx]["description"] = row[3] ? row[3] : "";
                out["data"][idx]["food_type"] = row[4] ? row[4] : "";
                out["data"][idx]["quantity"] = row[5] ? std::stod(row[5]) : 0.0;
                out["data"][idx]["quantity_remaining"] = row[6] ? std::stod(row[6]) : 0.0;
                out["data"][idx]["unit"] = row[7] ? row[7] : "";
                out["data"][idx]["prep_time"] = row[8] ? row[8] : "";
                out["data"][idx]["collection_deadline"] = row[9] ? row[9] : "";
                out["data"][idx]["pickup_location"] = p_loc;
                out["data"][idx]["pickup_latitude"] = p_lat;
                out["data"][idx]["pickup_longitude"] = p_lng;
                out["data"][idx]["delivery_preference"] = row[11] ? row[11] : "";
                out["data"][idx]["status"] = row[12] ? row[12] : "";
                out["data"][idx]["created_at"] = row[13] ? row[13] : "";
                ++idx;
            }
            mysql_free_result(res);
        }
        if (idx == 0) out["data"] = crow::json::wvalue(crow::json::wvalue::Type::Array);
        return crow::response(200, out);
    });

    // ─── Donations: Donor's Own List ──────────────────────────────────────────
    CROW_ROUTE(app, "/api/donations/mine").methods(crow::HTTPMethod::GET)([](const crow::request& req) -> crow::response {
        int uid = authenticate(req);
        if (uid <= 0) return crow::response(401, std::string("{\"error\":\"Unauthorized\"}"));

        auto& db = Database::instance();
        std::string q = "SELECT id, category, food_title, description, food_type, quantity, quantity_remaining, "
                        "unit, prep_time, collection_deadline, pickup_location, delivery_preference, status, created_at, "
                        "COALESCE(pickup_latitude, 20.0063), COALESCE(pickup_longitude, 73.7629) "
                        "FROM donations WHERE donor_id = " + std::to_string(uid) + " ORDER BY id DESC";
        auto* res = db.query(q);
        crow::json::wvalue out;
        out["success"] = true;
        size_t idx = 0;
        if (res) {
            MYSQL_ROW row;
            while ((row = mysql_fetch_row(res))) {
                std::string p_loc = row[10] ? row[10] : "";
                double p_lat = row[14] ? std::stod(row[14]) : 20.0063;
                double p_lng = row[15] ? std::stod(row[15]) : 73.7629;
                if (std::abs(p_lat) < 0.001 && std::abs(p_lng) < 0.001) {
                    auto coords = resolveNashikCoordinates(p_loc, 20.0063, 73.7629);
                    p_lat = coords.first;
                    p_lng = coords.second;
                }
                out["data"][idx]["id"] = std::stoi(row[0]);
                out["data"][idx]["category"] = row[1] ? row[1] : "";
                out["data"][idx]["food_title"] = row[2] ? row[2] : "";
                out["data"][idx]["description"] = row[3] ? row[3] : "";
                out["data"][idx]["food_type"] = row[4] ? row[4] : "";
                out["data"][idx]["quantity"] = row[5] ? std::stod(row[5]) : 0.0;
                out["data"][idx]["quantity_remaining"] = row[6] ? std::stod(row[6]) : 0.0;
                out["data"][idx]["unit"] = row[7] ? row[7] : "";
                out["data"][idx]["prep_time"] = row[8] ? row[8] : "";
                out["data"][idx]["collection_deadline"] = row[9] ? row[9] : "";
                out["data"][idx]["pickup_location"] = p_loc;
                out["data"][idx]["pickup_latitude"] = p_lat;
                out["data"][idx]["pickup_longitude"] = p_lng;
                out["data"][idx]["delivery_preference"] = row[11] ? row[11] : "";
                out["data"][idx]["status"] = row[12] ? row[12] : "";
                out["data"][idx]["created_at"] = row[13] ? row[13] : "";
                ++idx;
            }
            mysql_free_result(res);
        }
        if (idx == 0) out["data"] = crow::json::wvalue(crow::json::wvalue::Type::Array);
        return crow::response(200, out);
    });

    // ─── Donations: NGO Claim & Book Donation ─────────────────────────────────
    CROW_ROUTE(app, "/api/donations/<int>/claim").methods(crow::HTTPMethod::POST)([](const crow::request& req) -> crow::response {
        std::string role, status_val;
        int uid = authenticate(req, &role, &status_val);
        if (uid <= 0 || (role != "ngo" && role != "admin")) {
            return crow::response(403, std::string("{\"error\":\"Only authorized NGOs or administrators can claim donations.\"}"));
        }
        if (status_val != "VERIFIED" && role != "admin") {
            return crow::response(403, std::string("{\"error\":\"Account pending administrator verification. You will be able to book/claim donations once your NGO is verified by an administrator.\"}"));
        }

        std::string don_id_str = req.params.count("param0") ? req.params.at("param0") : "0";
        int donation_id = 0;
        try { donation_id = std::stoi(don_id_str); } catch (...) {}
        if (donation_id <= 0) {
            return crow::response(400, std::string("{\"error\":\"Valid donation id required.\"}"));
        }

        auto data = crow::json::parse_flat(req.body);
        double claim_qty = 0.0;
        if (!data["quantity"].empty()) {
            try { claim_qty = std::stod(data["quantity"]); } catch (...) {}
        }
        std::string delivery_pref = data["delivery_preference"].empty() ? "Volunteer Pickup" : data["delivery_preference"];

        auto& db = Database::instance();
        std::string q_don = "SELECT d.id, d.donor_id, d.food_title, d.category, d.quantity_remaining, d.unit, "
                            "COALESCE(d.pickup_location, 'College Road, Nashik, Maharashtra'), "
                            "COALESCE(d.pickup_latitude, 20.0063), COALESCE(d.pickup_longitude, 73.7629), "
                            "d.status, u.full_name "
                            "FROM donations d "
                            "JOIN users u ON u.id = d.donor_id "
                            "WHERE d.id = " + std::to_string(donation_id) + " LIMIT 1";
        auto* res_don = db.query(q_don);
        if (!res_don) return crow::response(404, std::string("{\"error\":\"Donation not found.\"}"));
        MYSQL_ROW row_don = mysql_fetch_row(res_don);
        if (!row_don) {
            mysql_free_result(res_don);
            return crow::response(404, std::string("{\"error\":\"Donation not found.\"}"));
        }

        double available_qty = row_don[4] ? std::stod(row_don[4]) : 0.0;
        std::string unit = row_don[5] ? row_don[5] : "Units";
        std::string don_loc = row_don[6] ? row_don[6] : "College Road, Nashik, Maharashtra";
        double don_lat = row_don[7] ? std::stod(row_don[7]) : 20.0063;
        double don_lng = row_don[8] ? std::stod(row_don[8]) : 73.7629;
        std::string don_status = row_don[9] ? row_don[9] : "";
        std::string food_title = row_don[2] ? row_don[2] : "";
        std::string donor_name = row_don[10] ? row_don[10] : "";
        mysql_free_result(res_don);

        if (don_status != "AVAILABLE" && don_status != "PARTIALLY_ALLOCATED") {
            return crow::response(400, std::string("{\"error\":\"This donation is no longer available for booking.\"}"));
        }
        if (available_qty <= 0) {
            return crow::response(400, std::string("{\"error\":\"Donation quantity is exhausted.\"}"));
        }

        if (claim_qty <= 0.0 || claim_qty > available_qty) {
            claim_qty = available_qty;
        }

        std::string ngo_loc = "Panchavati, Nashik, Maharashtra";
        double ngo_lat = 20.0110;
        double ngo_lng = 73.7915;
        std::string ngo_name = "NGO Community Partner";

        auto* res_ngo = db.query("SELECT n.organization_name, n.address, n.latitude, n.longitude, u.full_name "
                                 "FROM ngo_profiles n "
                                 "JOIN users u ON u.id = n.user_id "
                                 "WHERE n.user_id = " + std::to_string(uid) + " LIMIT 1");
        if (res_ngo) {
            MYSQL_ROW row_ngo = mysql_fetch_row(res_ngo);
            if (row_ngo) {
                if (row_ngo[0] && std::strlen(row_ngo[0]) > 0) ngo_name = row_ngo[0];
                else if (row_ngo[4] && std::strlen(row_ngo[4]) > 0) ngo_name = row_ngo[4];
                if (row_ngo[1] && std::strlen(row_ngo[1]) > 0) ngo_loc = row_ngo[1];
                if (row_ngo[2]) ngo_lat = std::stod(row_ngo[2]);
                if (row_ngo[3]) ngo_lng = std::stod(row_ngo[3]);
            }
            mysql_free_result(res_ngo);
        }

        // Allow NGO to specify destination location in Nashik
        std::string input_loc = !data["location"].empty() ? data["location"] : (!data["delivery_location"].empty() ? data["delivery_location"] : "");
        if (!input_loc.empty()) {
            ngo_loc = input_loc;
        }

        if (!data["latitude"].empty() && !data["longitude"].empty()) {
            try {
                double parsed_lat = std::stod(data["latitude"]);
                double parsed_lng = std::stod(data["longitude"]);
                if (std::isfinite(parsed_lat) && std::isfinite(parsed_lng) &&
                    parsed_lat >= -90.0 && parsed_lat <= 90.0 &&
                    parsed_lng >= -180.0 && parsed_lng <= 180.0 &&
                    !(std::abs(parsed_lat) < 0.001 && std::abs(parsed_lng) < 0.001)) {
                    ngo_lat = parsed_lat;
                    ngo_lng = parsed_lng;
                } else {
                    auto [nlat, nlng] = resolveNashikCoordinates(ngo_loc);
                    ngo_lat = nlat;
                    ngo_lng = nlng;
                }
            } catch (...) {
                auto [nlat, nlng] = resolveNashikCoordinates(ngo_loc);
                ngo_lat = nlat;
                ngo_lng = nlng;
            }
        } else {
            auto [nlat, nlng] = resolveNashikCoordinates(ngo_loc, ngo_lat, ngo_lng);
            ngo_lat = nlat;
            ngo_lng = nlng;
        }

        if (std::abs(don_lat) < 0.001 && std::abs(don_lng) < 0.001) {
            auto [dlat, dlng] = resolveNashikCoordinates(don_loc, 20.0063, 73.7629);
            don_lat = dlat;
            don_lng = dlng;
        }

        // Save updated NGO location in database
        db.exec("UPDATE ngo_profiles SET address = '" + db.escape(ngo_loc)
                + "', latitude = " + std::to_string(ngo_lat)
                + ", longitude = " + std::to_string(ngo_lng)
                + " WHERE user_id = " + std::to_string(uid));

        // Calculate shortest road-distance path using OSRM
        double dist_km = dsa::haversine(don_lat, don_lng, ngo_lat, ngo_lng);
        int duration_mins = std::max(1, static_cast<int>(std::round(dist_km * 3.5)));
        bool route_available = false;
        std::string route_provider = "haversine_fallback";
        try {
            auto routeRes = OsrmRoutingService::computeShortestRoute(don_lat, don_lng, ngo_lat, ngo_lng);
            if (routeRes.success && routeRes.route_available) {
                dist_km = routeRes.distance_km;
                duration_mins = routeRes.duration_mins;
                route_available = true;
                route_provider = routeRes.provider;
            }
        } catch (...) {}

        double priority_score = 98.0;

        db.beginTransaction();
        try {
            std::string req_sql = "INSERT INTO ngo_requests (ngo_id, category, quantity, quantity_remaining, unit, "
                                  "urgency, recipient_count, delivery_preference, location, latitude, longitude, status) VALUES ("
                                  + std::to_string(uid) + ", 'Cooked Food', " + std::to_string(claim_qty) + ", 0.0, '"
                                  + db.escape(unit) + "', 'HIGH', " + std::to_string(static_cast<int>(claim_qty * 1.5)) + ", '"
                                  + db.escape(delivery_pref) + "', '" + db.escape(ngo_loc) + "', "
                                  + std::to_string(ngo_lat) + ", " + std::to_string(ngo_lng) + ", 'ALLOCATED')";
            db.exec(req_sql);
            long long req_id = db.lastInsertId();

            double remaining = available_qty - claim_qty;
            std::string new_don_status = (remaining <= 0.001) ? "ALLOCATED" : "PARTIALLY_ALLOCATED";
            db.exec("UPDATE donations SET quantity_remaining = " + std::to_string(remaining)
                    + ", status = '" + new_don_status + "' WHERE id = " + std::to_string(donation_id));

            std::string alloc_sql = "INSERT INTO allocations (donation_id, request_id, quantity_allocated, unit, status, distance_km, priority_score) VALUES ("
                                    + std::to_string(donation_id) + ", " + std::to_string(req_id) + ", "
                                    + std::to_string(claim_qty) + ", '" + db.escape(unit) + "', 'PENDING_COLLECTION', "
                                    + std::to_string(dist_km) + ", " + std::to_string(priority_score) + ")";
            db.exec(alloc_sql);
            long long alloc_id = db.lastInsertId();

            std::string deliv_sql = "INSERT INTO delivery_assignments (allocation_id, status, pickup_address, delivery_address) VALUES ("
                                    + std::to_string(alloc_id) + ", 'ASSIGNED', '" + db.escape(don_loc) + "', '" + db.escape(ngo_loc) + "')";
            db.exec(deliv_sql);

            db.exec("INSERT INTO audit_logs (user_id, action, entity_type, entity_id) VALUES ("
                    + std::to_string(uid) + ", 'CLAIM_DONATION', 'donations', " + std::to_string(donation_id) + ")");

            db.commit();

            crow::json::wvalue res;
            res["success"] = true;
            res["data"]["allocation_id"] = alloc_id;
            res["data"]["donation_id"] = donation_id;
            res["data"]["quantity_allocated"] = claim_qty;
            res["data"]["unit"] = unit;
            res["data"]["distance_km"] = dist_km;
            res["data"]["duration_mins"] = duration_mins;
            res["data"]["route_available"] = route_available;
            res["data"]["route_provider"] = route_provider;
            res["data"]["food_title"] = food_title;
            res["data"]["donor_name"] = donor_name;
            res["data"]["donor_location"] = don_loc;
            res["data"]["donor_lat"] = don_lat;
            res["data"]["donor_lng"] = don_lng;
            res["data"]["ngo_name"] = ngo_name;
            res["data"]["ngo_location"] = ngo_loc;
            res["data"]["ngo_lat"] = ngo_lat;
            res["data"]["ngo_lng"] = ngo_lng;
            return crow::response(200, res);
        } catch (const std::exception& e) {
            db.rollback();
            return crow::response(500, std::string("{\"error\":\"Booking failed: ") + e.what() + "\"}");
        }
    });

    // ─── Requests: Create NGO Need ────────────────────────────────────────────
    CROW_ROUTE(app, "/api/requests").methods(crow::HTTPMethod::POST)([](const crow::request& req) -> crow::response {
        std::string role;
        int uid = authenticate(req, &role);
        if (uid <= 0) return crow::response(401, std::string("{\"error\":\"Unauthorized\"}"));
        if (role != "ngo" && role != "admin") {
            return crow::response(403, std::string("{\"error\":\"Only registered NGOs can submit food requests.\"}"));
        }

        auto data = crow::json::parse_flat(req.body);
        std::string cat    = data["category"].empty() ? "Cooked Food" : data["category"];
        double qty         = data["quantity"].empty() ? 0.0 : std::stod(data["quantity"]);
        std::string unit   = data["unit"].empty() ? "Plates" : data["unit"];
        std::string urg    = data["urgency"].empty() ? "MEDIUM" : data["urgency"];
        int rec_cnt        = data["recipient_count"].empty() ? 0 : std::stoi(data["recipient_count"]);
        std::string deliv  = data["delivery_preference"].empty() ? "Volunteer Pickup" : data["delivery_preference"];
        std::string loc    = data["location"];
        std::string notes  = data["additional_notes"];

        if (qty <= 0.0 || loc.empty()) {
            return crow::response(400, std::string("{\"error\":\"Quantity and delivery location are required.\"}"));
        }

        auto& db = Database::instance();
        auto [req_lat, req_lng] = resolveNashikCoordinates(loc);
        if (!data["latitude"].empty() && !data["longitude"].empty()) {
            try {
                double plat = std::stod(data["latitude"]);
                double plng = std::stod(data["longitude"]);
                if (std::isfinite(plat) && std::isfinite(plng) &&
                    plat >= -90.0 && plat <= 90.0 &&
                    plng >= -180.0 && plng <= 180.0 &&
                    !(std::abs(plat) < 0.001 && std::abs(plng) < 0.001)) {
                    req_lat = plat;
                    req_lng = plng;
                }
            } catch (...) {}
        }
        std::string sql = "INSERT INTO ngo_requests (ngo_id, category, quantity, quantity_remaining, unit, "
                          "urgency, recipient_count, delivery_preference, location, latitude, longitude, additional_notes, status) VALUES ("
                          + std::to_string(uid) + ", '"
                          + db.escape(cat) + "', "
                          + std::to_string(qty) + ", "
                          + std::to_string(qty) + ", '"
                          + db.escape(unit) + "', '"
                          + db.escape(urg) + "', "
                          + std::to_string(rec_cnt) + ", '"
                          + db.escape(deliv) + "', '"
                          + db.escape(loc) + "', "
                          + std::to_string(req_lat) + ", "
                          + std::to_string(req_lng) + ", '"
                          + db.escape(notes) + "', 'OPEN')";
        try {
            db.exec(sql);
            long long rid = db.lastInsertId();
            crow::json::wvalue res;
            res["success"] = true;
            res["data"]["id"] = rid;
            return crow::response(201, res);
        } catch (const std::exception& e) {
            return crow::response(500, std::string("{\"error\":\"") + e.what() + "\"}");
        }
    });

    // ─── Requests: List NGO's Requests ────────────────────────────────────────
    CROW_ROUTE(app, "/api/requests/mine").methods(crow::HTTPMethod::GET)([](const crow::request& req) -> crow::response {
        int uid = authenticate(req);
        if (uid <= 0) return crow::response(401, std::string("{\"error\":\"Unauthorized\"}"));

        auto& db = Database::instance();
        std::string q = "SELECT id, category, quantity, quantity_remaining, unit, urgency, "
                        "recipient_count, delivery_preference, location, status, created_at "
                        "FROM ngo_requests WHERE ngo_id = " + std::to_string(uid) + " ORDER BY id DESC";
        auto* res = db.query(q);
        crow::json::wvalue out;
        out["success"] = true;
        size_t idx = 0;
        if (res) {
            MYSQL_ROW row;
            while ((row = mysql_fetch_row(res))) {
                out["data"][idx]["id"] = std::stoi(row[0]);
                out["data"][idx]["category"] = row[1] ? row[1] : "";
                out["data"][idx]["quantity"] = row[2] ? std::stod(row[2]) : 0.0;
                out["data"][idx]["quantity_remaining"] = row[3] ? std::stod(row[3]) : 0.0;
                out["data"][idx]["unit"] = row[4] ? row[4] : "";
                out["data"][idx]["urgency"] = row[5] ? row[5] : "";
                out["data"][idx]["recipient_count"] = row[6] ? std::stoi(row[6]) : 0;
                out["data"][idx]["delivery_preference"] = row[7] ? row[7] : "";
                out["data"][idx]["location"] = row[8] ? row[8] : "";
                out["data"][idx]["status"] = row[9] ? row[9] : "";
                out["data"][idx]["created_at"] = row[10] ? row[10] : "";
                ++idx;
            }
            mysql_free_result(res);
        }
        if (idx == 0) out["data"] = crow::json::wvalue(crow::json::wvalue::Type::Array);
        return crow::response(200, out);
    });

    // ─── Allocations: Run C++ DSA Allocation Engine ───────────────────────────
    CROW_ROUTE(app, "/api/allocations/run").methods(crow::HTTPMethod::POST)([](const crow::request& req) -> crow::response {
        int uid = authenticate(req);
        if (uid <= 0) return crow::response(401, std::string("{\"error\":\"Unauthorized\"}"));

        auto& db = Database::instance();

        std::vector<dsa::DonationNode> donations;
        auto* d_res = db.query("SELECT d.id, d.donor_id, d.quantity_remaining, d.unit, d.category, "
                               "TIMESTAMPDIFF(MINUTE, NOW(), d.collection_deadline)/60.0, "
                               "COALESCE(d.pickup_latitude, 20.0063), COALESCE(d.pickup_longitude, 73.7629), "
                               "d.delivery_preference, (u.verification_status = 'VERIFIED') "
                               "FROM donations d JOIN users u ON u.id = d.donor_id "
                               "WHERE d.status = 'AVAILABLE' AND d.collection_deadline > NOW() AND d.quantity_remaining > 0");
        if (d_res) {
            MYSQL_ROW row;
            while ((row = mysql_fetch_row(d_res))) {
                donations.push_back({
                    std::stoi(row[0]),
                    std::stoi(row[1]),
                    std::stod(row[2]),
                    row[3] ? row[3] : "",
                    row[4] ? row[4] : "",
                    row[5] ? std::stod(row[5]) : 0.0,
                    row[6] ? std::stod(row[6]) : 0.0,
                    row[7] ? std::stod(row[7]) : 0.0,
                    row[8] ? row[8] : "",
                    row[9] && std::string(row[9]) == "1"
                });
            }
            mysql_free_result(d_res);
        }

        std::vector<dsa::RequestNode> requests;
        auto* r_res = db.query("SELECT r.id, r.ngo_id, r.quantity_remaining, r.unit, r.category, "
                               "CASE r.urgency WHEN 'CRITICAL' THEN 4 WHEN 'HIGH' THEN 3 WHEN 'MEDIUM' THEN 2 ELSE 1 END, "
                               "COALESCE(r.latitude, 20.0110), COALESCE(r.longitude, 73.7915), "
                               "r.delivery_preference, (u.verification_status = 'VERIFIED') "
                               "FROM ngo_requests r JOIN users u ON u.id = r.ngo_id "
                               "WHERE r.status IN ('OPEN', 'PARTIALLY_ALLOCATED') AND r.quantity_remaining > 0");
        if (r_res) {
            MYSQL_ROW row;
            while ((row = mysql_fetch_row(r_res))) {
                requests.push_back({
                    std::stoi(row[0]),
                    std::stoi(row[1]),
                    std::stod(row[2]),
                    row[3] ? row[3] : "",
                    row[4] ? row[4] : "",
                    row[5] ? std::stoi(row[5]) : 2,
                    row[6] ? std::stod(row[6]) : 0.0,
                    row[7] ? std::stod(row[7]) : 0.0,
                    row[8] ? row[8] : "",
                    row[9] && std::string(row[9]) == "1"
                });
            }
            mysql_free_result(r_res);
        }

        int candidates_considered = 0;
        auto start_t = std::chrono::high_resolution_clock::now();
        auto matches = dsa::greedyAllocate(donations, requests, candidates_considered);
        auto end_t = std::chrono::high_resolution_clock::now();
        double elapsed_ms = std::chrono::duration<double, std::milli>(end_t - start_t).count();

        db.beginTransaction();
        int allocated_count = 0;
        double total_qty_allocated = 0.0;
        try {
            for (const auto& m : matches) {
                std::string alloc_sql = "INSERT INTO allocations (donation_id, request_id, quantity_allocated, unit, "
                                        "status, distance_km, priority_score) VALUES ("
                                        + std::to_string(m.donation_id) + ", "
                                        + std::to_string(m.request_id) + ", "
                                        + std::to_string(m.quantity_allocated) + ", '"
                                        + db.escape(m.unit) + "', 'PENDING_COLLECTION', "
                                        + std::to_string(m.distance_km) + ", "
                                        + std::to_string(m.priority_score) + ")";
                db.exec(alloc_sql);

                db.exec("UPDATE donations SET quantity_remaining = quantity_remaining - " + std::to_string(m.quantity_allocated)
                        + ", status = IF(quantity_remaining <= 0, 'ALLOCATED', 'AVAILABLE') WHERE id = " + std::to_string(m.donation_id));

                db.exec("UPDATE ngo_requests SET quantity_remaining = quantity_remaining - " + std::to_string(m.quantity_allocated)
                        + ", status = IF(quantity_remaining <= 0, 'ALLOCATED', 'PARTIALLY_ALLOCATED') WHERE id = " + std::to_string(m.request_id));

                ++allocated_count;
                total_qty_allocated += m.quantity_allocated;
            }
            db.commit();
        } catch (const std::exception& e) {
            db.rollback();
            return crow::response(500, std::string("{\"error\":\"Allocation transaction aborted: ") + e.what() + "\"}");
        }

        crow::json::wvalue res;
        res["success"] = true;
        res["data"]["allocations_made"] = allocated_count;
        res["data"]["total_quantity_allocated"] = total_qty_allocated;
        res["data"]["candidates_considered"] = candidates_considered;
        res["data"]["execution_time_ms"] = elapsed_ms;
        return crow::response(200, res);
    });

    // ─── Allocations: List ────────────────────────────────────────────────────
    CROW_ROUTE(app, "/api/allocations").methods(crow::HTTPMethod::GET)([](const crow::request& req) -> crow::response {
        int uid = authenticate(req);
        if (uid <= 0) return crow::response(401, std::string("{\"error\":\"Unauthorized\"}"));

        auto& db = Database::instance();
        std::string q = "SELECT a.id, a.donation_id, a.request_id, a.quantity_allocated, a.unit, "
                        "a.status, a.distance_km, a.priority_score, a.created_at, "
                        "d.food_title, u_don.full_name, u_ngo.full_name, "
                        "COALESCE(d.pickup_location, 'College Road, Nashik, Maharashtra'), "
                        "COALESCE(d.pickup_latitude, 20.0063), COALESCE(d.pickup_longitude, 73.7629), "
                        "COALESCE(r.location, 'Panchavati, Nashik, Maharashtra'), "
                        "COALESCE(r.latitude, 20.0110), COALESCE(r.longitude, 73.7915) "
                        "FROM allocations a "
                        "JOIN donations d ON d.id = a.donation_id "
                        "JOIN users u_don ON u_don.id = d.donor_id "
                        "JOIN ngo_requests r ON r.id = a.request_id "
                        "JOIN users u_ngo ON u_ngo.id = r.ngo_id "
                        "ORDER BY a.id DESC LIMIT 50";
        auto* res = db.query(q);
        crow::json::wvalue out;
        out["success"] = true;
        size_t idx = 0;
        if (res) {
            MYSQL_ROW row;
            while ((row = mysql_fetch_row(res))) {
                out["data"][idx]["id"] = std::stoi(row[0]);
                out["data"][idx]["donation_id"] = std::stoi(row[1]);
                out["data"][idx]["request_id"] = std::stoi(row[2]);
                out["data"][idx]["quantity_allocated"] = row[3] ? std::stod(row[3]) : 0.0;
                out["data"][idx]["unit"] = row[4] ? row[4] : "";
                out["data"][idx]["status"] = row[5] ? row[5] : "";
                out["data"][idx]["distance_km"] = row[6] ? std::stod(row[6]) : 0.0;
                out["data"][idx]["priority_score"] = row[7] ? std::stod(row[7]) : 0.0;
                out["data"][idx]["created_at"] = row[8] ? row[8] : "";
                out["data"][idx]["food_title"] = row[9] ? row[9] : "";
                out["data"][idx]["donor_name"] = row[10] ? row[10] : "";
                out["data"][idx]["ngo_name"] = row[11] ? row[11] : "";
                out["data"][idx]["donor_location"] = row[12] ? row[12] : "College Road, Nashik, Maharashtra";
                out["data"][idx]["donor_lat"] = row[13] ? std::stod(row[13]) : 20.0063;
                out["data"][idx]["donor_lng"] = row[14] ? std::stod(row[14]) : 73.7629;
                out["data"][idx]["ngo_location"] = row[15] ? row[15] : "Panchavati, Nashik, Maharashtra";
                out["data"][idx]["ngo_lat"] = row[16] ? std::stod(row[16]) : 20.0110;
                out["data"][idx]["ngo_lng"] = row[17] ? std::stod(row[17]) : 73.7915;
                ++idx;
            }
            mysql_free_result(res);
        }
        if (idx == 0) out["data"] = crow::json::wvalue(crow::json::wvalue::Type::Array);
        return crow::response(200, out);
    });

    // ─── Admin: DSA Performance Evaluation ────────────────────────────────────
    CROW_ROUTE(app, "/api/admin/dsa-eval").methods(crow::HTTPMethod::POST)([](const crow::request& req) -> crow::response {
        std::string role;
        int uid = authenticate(req, &role);
        if (uid <= 0 || role != "admin") {
            return crow::response(403, std::string("{\"error\":\"Administrator privileges required to run DSA evaluations.\"}"));
        }

        auto& db = Database::instance();
        std::vector<dsa::DonationNode> test_donations;
        std::vector<dsa::RequestNode>  test_requests;

        auto* d_res = db.query("SELECT id, donor_id, quantity, unit, category, "
                               "TIMESTAMPDIFF(MINUTE, NOW(), collection_deadline)/60.0, "
                               "COALESCE(pickup_latitude, 20.0063), COALESCE(pickup_longitude, 73.7629), "
                               "delivery_preference, 1 FROM donations LIMIT 200");
        if (d_res) {
            MYSQL_ROW row;
            while ((row = mysql_fetch_row(d_res))) {
                test_donations.push_back({
                    std::stoi(row[0]), std::stoi(row[1]), std::stod(row[2]),
                    row[3] ? row[3] : "", row[4] ? row[4] : "",
                    row[5] ? std::stod(row[5]) : 12.0,
                    row[6] ? std::stod(row[6]) : 20.0063, row[7] ? std::stod(row[7]) : 73.7629,
                    row[8] ? row[8] : "", true
                });
            }
            mysql_free_result(d_res);
        }

        auto* r_res = db.query("SELECT id, ngo_id, quantity, unit, category, "
                               "CASE urgency WHEN 'CRITICAL' THEN 4 WHEN 'HIGH' THEN 3 WHEN 'MEDIUM' THEN 2 ELSE 1 END, "
                               "COALESCE(latitude, 20.0110), COALESCE(longitude, 73.7915), "
                               "delivery_preference, 1 FROM ngo_requests LIMIT 200");
        if (r_res) {
            MYSQL_ROW row;
            while ((row = mysql_fetch_row(r_res))) {
                test_requests.push_back({
                    std::stoi(row[0]), std::stoi(row[1]), std::stod(row[2]),
                    row[3] ? row[3] : "", row[4] ? row[4] : "",
                    row[5] ? std::stoi(row[5]) : 2,
                    row[6] ? std::stod(row[6]) : 20.0110, row[7] ? std::stod(row[7]) : 73.7915,
                    row[8] ? row[8] : "", true
                });
            }
            mysql_free_result(r_res);
        }

        auto base_don = test_donations;
        auto base_req = test_requests;
        int base_candidates = 0;
        auto t1 = std::chrono::high_resolution_clock::now();
        auto base_matches = dsa::baselineAllocate(base_don, base_req, base_candidates);
        auto t2 = std::chrono::high_resolution_clock::now();
        double base_time = std::chrono::duration<double, std::milli>(t2 - t1).count();

        double base_qty = 0.0, base_dist = 0.0;
        for (const auto& m : base_matches) { base_qty += m.quantity_allocated; base_dist += m.distance_km; }

        auto dsa_don = test_donations;
        auto dsa_req = test_requests;
        int dsa_candidates = 0;
        auto t3 = std::chrono::high_resolution_clock::now();
        auto dsa_matches = dsa::greedyAllocate(dsa_don, dsa_req, dsa_candidates);
        auto t4 = std::chrono::high_resolution_clock::now();
        double dsa_time = std::chrono::duration<double, std::milli>(t4 - t3).count();

        double dsa_qty = 0.0, dsa_dist = 0.0;
        for (const auto& m : dsa_matches) { dsa_qty += m.quantity_allocated; dsa_dist += m.distance_km; }

        crow::json::wvalue out;
        out["success"] = true;

        out["data"]["baseline"]["strategy"] = "Baseline (FIFO)";
        out["data"]["baseline"]["allocated_count"] = static_cast<int>(base_matches.size());
        out["data"]["baseline"]["quantity_allocated"] = base_qty;
        out["data"]["baseline"]["candidates_considered"] = base_candidates;
        out["data"]["baseline"]["total_distance_km"] = base_dist;
        out["data"]["baseline"]["execution_time_ms"] = base_time;

        out["data"]["dsa"]["strategy"] = "DSA (Greedy + Priority Queue + Dijkstra)";
        out["data"]["dsa"]["allocated_count"] = static_cast<int>(dsa_matches.size());
        out["data"]["dsa"]["quantity_allocated"] = dsa_qty;
        out["data"]["dsa"]["candidates_considered"] = dsa_candidates;
        out["data"]["dsa"]["total_distance_km"] = dsa_dist;
        out["data"]["dsa"]["execution_time_ms"] = dsa_time;

        return crow::response(200, out);
    });

    // ─── Admin: List Platform Users ───────────────────────────────────────────
    CROW_ROUTE(app, "/api/admin/users").methods(crow::HTTPMethod::GET)([](const crow::request& req) -> crow::response {
        std::string role;
        int uid = authenticate(req, &role);
        if (uid <= 0 || role != "admin") return crow::response(403, std::string("{\"error\":\"Admin privileges required.\"}"));

        auto& db = Database::instance();
        auto* res = db.query("SELECT id, email, full_name, role, verification_status, created_at FROM users ORDER BY id DESC LIMIT 100");
        crow::json::wvalue out;
        out["success"] = true;
        size_t idx = 0;
        if (res) {
            MYSQL_ROW row;
            while ((row = mysql_fetch_row(res))) {
                out["data"][idx]["id"] = std::stoi(row[0]);
                out["data"][idx]["email"] = row[1] ? row[1] : "";
                out["data"][idx]["full_name"] = row[2] ? row[2] : "";
                out["data"][idx]["role"] = row[3] ? row[3] : "";
                out["data"][idx]["verification_status"] = row[4] ? row[4] : "";
                out["data"][idx]["created_at"] = row[5] ? row[5] : "";
                ++idx;
            }
            mysql_free_result(res);
        }
        if (idx == 0) out["data"] = crow::json::wvalue(crow::json::wvalue::Type::Array);
        return crow::response(200, out);
    });

    // ─── Admin: Verify or Reject User ─────────────────────────────────────────
    CROW_ROUTE(app, "/api/admin/users/<int>/verify").methods(crow::HTTPMethod::POST)([](const crow::request& req) -> crow::response {
        std::string role;
        int uid = authenticate(req, &role);
        if (uid <= 0 || role != "admin") return crow::response(403, std::string("{\"error\":\"Admin privileges required.\"}"));

        auto data = crow::json::parse_flat(req.body);
        std::string action = data["action"];
        std::string new_status = (action == "approve") ? "VERIFIED" : "REJECTED";

        std::string target_user_id = req.params.count("param0") ? req.params.at("param0") : "0";
        if (target_user_id == "0") return crow::response(400, std::string("{\"error\":\"Target user id required.\"}"));

        auto& db = Database::instance();
        db.exec("UPDATE users SET verification_status = '" + new_status + "' WHERE id = " + target_user_id);
        db.exec("UPDATE donor_profiles SET verification_status = '" + new_status + "' WHERE user_id = " + target_user_id);
        db.exec("UPDATE ngo_profiles SET verification_status = '" + new_status + "' WHERE user_id = " + target_user_id);

        crow::json::wvalue res;
        res["success"] = true;
        res["message"] = "User verification status updated to " + new_status;
        return crow::response(200, res);
    });

    // ─── Admin: Platform Stats ────────────────────────────────────────────────
    CROW_ROUTE(app, "/api/admin/stats").methods(crow::HTTPMethod::GET)([](const crow::request& req) -> crow::response {
        std::string role;
        int uid = authenticate(req, &role);
        if (uid <= 0 || role != "admin") return crow::response(403, std::string("{\"error\":\"Admin privileges required.\"}"));

        auto& db = Database::instance();
        crow::json::wvalue stats;
        stats["success"] = true;

        auto* u_res = db.query("SELECT COUNT(*) FROM users");
        if (u_res) { MYSQL_ROW r = mysql_fetch_row(u_res); stats["data"]["total_users"] = std::stoi(r[0]); mysql_free_result(u_res); }

        auto* d_res = db.query("SELECT COUNT(*), COALESCE(SUM(quantity), 0) FROM donations");
        if (d_res) { MYSQL_ROW r = mysql_fetch_row(d_res); stats["data"]["total_donations"] = std::stoi(r[0]); stats["data"]["total_food_donated"] = std::stod(r[1]); mysql_free_result(d_res); }

        auto* a_res = db.query("SELECT COUNT(*), COALESCE(SUM(quantity_allocated), 0) FROM allocations");
        if (a_res) { MYSQL_ROW r = mysql_fetch_row(a_res); stats["data"]["total_allocations"] = std::stoi(r[0]); stats["data"]["total_food_allocated"] = std::stod(r[1]); mysql_free_result(a_res); }

        return crow::response(200, stats);
    });

    // ─── Admin: Audit Logs ────────────────────────────────────────────────────
    CROW_ROUTE(app, "/api/admin/audit-logs").methods(crow::HTTPMethod::GET)([](const crow::request& req) -> crow::response {
        std::string role;
        int uid = authenticate(req, &role);
        if (uid <= 0 || role != "admin") return crow::response(403, std::string("{\"error\":\"Admin privileges required.\"}"));

        auto& db = Database::instance();
        auto* res = db.query("SELECT id, action, entity_type, entity_id, created_at FROM audit_logs ORDER BY id DESC LIMIT 50");
        crow::json::wvalue out;
        out["success"] = true;
        size_t idx = 0;
        if (res) {
            MYSQL_ROW row;
            while ((row = mysql_fetch_row(res))) {
                out["data"][idx]["id"] = std::stoi(row[0]);
                out["data"][idx]["action"] = row[1] ? row[1] : "";
                out["data"][idx]["entity_type"] = row[2] ? row[2] : "";
                out["data"][idx]["entity_id"] = row[3] ? std::stoi(row[3]) : 0;
                out["data"][idx]["created_at"] = row[4] ? row[4] : "";
                ++idx;
            }
            mysql_free_result(res);
        }
        if (idx == 0) out["data"] = crow::json::wvalue(crow::json::wvalue::Type::Array);
        return crow::response(200, out);
    });

    app.port(8080).multithreaded().run();
    return 0;
}
