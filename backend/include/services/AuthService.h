#pragma once
#include <string>
#include <optional>
#include <stdexcept>
#include <sstream>
#include <iomanip>
#include <ctime>
#include <vector>
#include <openssl/evp.h>
#include <openssl/hmac.h>
#include "../models/User.h"
#include "../database/Database.h"

class AuthService {
public:
    static AuthService& instance() {
        static AuthService inst;
        return inst;
    }

    void setJwtSecret(const std::string& secret) {
        jwt_secret_ = secret;
    }

    std::string hashPassword(const std::string& password) {
        unsigned char result[EVP_MAX_MD_SIZE];
        unsigned int len = 0;
        HMAC(EVP_sha256(),
             jwt_secret_.c_str(), jwt_secret_.size(),
             reinterpret_cast<const unsigned char*>(password.c_str()), password.size(),
             result, &len);
        std::ostringstream oss;
        for (unsigned int i = 0; i < len; ++i) {
            oss << std::hex << std::setw(2) << std::setfill('0') << static_cast<int>(result[i]);
        }
        return oss.str();
    }

    bool verifyPassword(const std::string& password, const std::string& hash) {
        return hashPassword(password) == hash;
    }

    std::string generateToken(int user_id, const std::string& role) {
        std::string payload = std::to_string(user_id) + ":" + role + ":" + std::to_string(std::time(nullptr));
        std::string sig = hmacSign(payload);
        return base64Encode(payload) + "." + sig.substr(0, 32);
    }

    int verifyToken(const std::string& token) {
        auto dot = token.find('.');
        if (dot == std::string::npos) return -1;
        std::string payload = base64Decode(token.substr(0, dot));
        std::string sig = token.substr(dot + 1);
        if (hmacSign(payload).substr(0, 32) != sig) return -1;

        auto p1 = payload.find(':');
        if (p1 == std::string::npos) return -1;
        try {
            return std::stoi(payload.substr(0, p1));
        } catch (...) {
            return -1;
        }
    }

    std::optional<User> findByEmail(const std::string& email) {
        auto& db = Database::instance();
        std::string q = "SELECT id, email, password_hash, full_name, role, google_sub, "
                        "verification_status, profile_complete, has_seen_story, created_at "
                        "FROM users WHERE email = '" + db.escape(email) + "' LIMIT 1";
        auto* res = db.query(q);
        if (!res) return std::nullopt;
        MYSQL_ROW row = mysql_fetch_row(res);
        if (!row) {
            mysql_free_result(res);
            return std::nullopt;
        }
        User u = rowToUser(row);
        mysql_free_result(res);
        return u;
    }

    std::optional<User> findById(int id) {
        auto& db = Database::instance();
        std::string q = "SELECT id, email, password_hash, full_name, role, google_sub, "
                        "verification_status, profile_complete, has_seen_story, created_at "
                        "FROM users WHERE id = " + std::to_string(id) + " LIMIT 1";
        auto* res = db.query(q);
        if (!res) return std::nullopt;
        MYSQL_ROW row = mysql_fetch_row(res);
        if (!row) {
            mysql_free_result(res);
            return std::nullopt;
        }
        User u = rowToUser(row);
        mysql_free_result(res);
        return u;
    }

    std::optional<User> findByGoogleSub(const std::string& sub) {
        auto& db = Database::instance();
        std::string q = "SELECT id, email, password_hash, full_name, role, google_sub, "
                        "verification_status, profile_complete, has_seen_story, created_at "
                        "FROM users WHERE google_sub = '" + db.escape(sub) + "' LIMIT 1";
        auto* res = db.query(q);
        if (!res) return std::nullopt;
        MYSQL_ROW row = mysql_fetch_row(res);
        if (!row) {
            mysql_free_result(res);
            return std::nullopt;
        }
        User u = rowToUser(row);
        mysql_free_result(res);
        return u;
    }

    User createUser(const std::string& email, const std::string& password,
                    const std::string& full_name, const std::string& role,
                    const std::string& google_sub = "")
    {
        auto& db = Database::instance();
        std::string hash = password.empty() ? "" : hashPassword(password);
        std::string gsub = google_sub.empty() ? "NULL" : "'" + db.escape(google_sub) + "'";
        std::string q = "INSERT INTO users (email, password_hash, full_name, role, google_sub, verification_status) VALUES ('"
                        + db.escape(email) + "', '"
                        + db.escape(hash) + "', '"
                        + db.escape(full_name) + "', '"
                        + db.escape(role) + "', "
                        + gsub + ", 'PENDING')";
        db.exec(q);
        long long id = db.lastInsertId();
        auto u = findById(static_cast<int>(id));
        if (!u) throw std::runtime_error("User insertion succeeded but could not be retrieved");
        return *u;
    }

private:
    AuthService() : jwt_secret_("foodshare_production_secret_key_9874") {}
    std::string jwt_secret_;

    User rowToUser(MYSQL_ROW row) {
        User u;
        u.id                  = row[0] ? std::stoi(row[0]) : 0;
        u.email               = row[1] ? row[1] : "";
        u.password_hash       = row[2] ? row[2] : "";
        u.full_name           = row[3] ? row[3] : "";
        u.role                = row[4] ? row[4] : "donor";
        u.google_sub          = row[5] ? row[5] : "";
        u.verification_status = row[6] ? row[6] : "PENDING";
        u.profile_complete    = row[7] && std::string(row[7]) == "1";
        u.has_seen_story      = row[8] && std::string(row[8]) == "1";
        u.created_at          = row[9] ? row[9] : "";
        return u;
    }

    std::string hmacSign(const std::string& data) {
        unsigned char result[EVP_MAX_MD_SIZE];
        unsigned int len = 0;
        HMAC(EVP_sha256(),
             jwt_secret_.c_str(), jwt_secret_.size(),
             reinterpret_cast<const unsigned char*>(data.c_str()), data.size(),
             result, &len);
        std::ostringstream oss;
        for (unsigned int i = 0; i < len; ++i) {
            oss << std::hex << std::setw(2) << std::setfill('0') << static_cast<int>(result[i]);
        }
        return oss.str();
    }

public:
    static std::string base64Encode(const std::string& s) {
        static const char* b64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
        std::string out;
        int val = 0, valb = -6;
        for (unsigned char c : s) {
            val = (val << 8) + c;
            valb += 8;
            while (valb >= 0) {
                out.push_back(b64[(val >> valb) & 0x3F]);
                valb -= 6;
            }
        }
        if (valb > -6) out.push_back(b64[((val << 8) >> (valb + 8)) & 0x3F]);
        while (out.size() % 4) out.push_back('=');
        return out;
    }

    static std::string base64Decode(const std::string& s) {
        static const std::string b64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
        std::string out;
        std::vector<int> T(256, -1);
        for (int i = 0; i < 64; i++) T[static_cast<unsigned char>(b64[i])] = i;
        int val = 0, valb = -8;
        for (unsigned char c : s) {
            if (T[c] == -1) break;
            val = (val << 6) + T[c];
            valb += 6;
            if (valb >= 0) {
                out.push_back(static_cast<char>((val >> valb) & 0xFF));
                valb -= 8;
            }
        }
        return out;
    }

private:
};

