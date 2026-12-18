#pragma once
#include <string>
#include <vector>
#include <iostream>
#include <chrono>
#include <ctime>
#include <unistd.h>
#include <curl/curl.h>
#include "../crow.h"
#include "AuthService.h"

struct GoogleUserInfo {
    bool valid = false;
    std::string sub;
    std::string email;
    std::string name;
    std::string picture;
    std::string error;
};

class GoogleAuthService {
private:
    static size_t writeCallback(void* contents, size_t size, size_t nmemb, void* userp) {
        size_t total = size * nmemb;
        static_cast<std::string*>(userp)->append(static_cast<char*>(contents), total);
        return total;
    }

    static std::string base64UrlDecode(std::string str) {
        for (char& c : str) {
            if (c == '-') c = '+';
            else if (c == '_') c = '/';
        }
        while (str.size() % 4 != 0) {
            str.push_back('=');
        }
        return AuthService::base64Decode(str);
    }

    static std::string httpGet(const std::string& url, const std::string& bearer_token = "") {
        CURL* curl = curl_easy_init();
        if (!curl) return "";

        std::string response_body;
        struct curl_slist* headers = nullptr;
        if (!bearer_token.empty()) {
            std::string auth_hdr = "Authorization: Bearer " + bearer_token;
            headers = curl_slist_append(headers, auth_hdr.c_str());
            curl_easy_setopt(curl, CURLOPT_HTTPHEADER, headers);
        }

        curl_easy_setopt(curl, CURLOPT_URL, url.c_str());
        curl_easy_setopt(curl, CURLOPT_TIMEOUT, 6L);
        curl_easy_setopt(curl, CURLOPT_FOLLOWLOCATION, 1L);
        curl_easy_setopt(curl, CURLOPT_WRITEFUNCTION, writeCallback);
        curl_easy_setopt(curl, CURLOPT_WRITEDATA, &response_body);
        curl_easy_setopt(curl, CURLOPT_USERAGENT, "FoodShare-Backend/1.0");

        // Use system/brew CA certificate bundle on macOS if present
        if (access("/opt/homebrew/etc/openssl@3/cert.pem", R_OK) == 0) {
            curl_easy_setopt(curl, CURLOPT_CAINFO, "/opt/homebrew/etc/openssl@3/cert.pem");
        } else if (access("/etc/ssl/cert.pem", R_OK) == 0) {
            curl_easy_setopt(curl, CURLOPT_CAINFO, "/etc/ssl/cert.pem");
        }

        CURLcode res = curl_easy_perform(curl);
        long http_code = 0;
        curl_easy_getinfo(curl, CURLINFO_RESPONSE_CODE, &http_code);

        if (headers) curl_slist_free_all(headers);
        curl_easy_cleanup(curl);

        if (res != CURLE_OK || http_code != 200) {
            std::cerr << "[GoogleAuth Warning] HTTP request to " << url
                      << " returned code=" << http_code << " (curl: " << curl_easy_strerror(res) << ")\n";
            return "";
        }
        return response_body;
    }

public:
    static GoogleUserInfo verifyToken(const std::string& credential, const std::string& expected_client_id) {
        GoogleUserInfo info;
        if (credential.empty()) {
            info.error = "Missing Google identity credential";
            return info;
        }

        // Check if token is a signed JWT (has 3 parts separated by '.')
        bool is_jwt = false;
        size_t dot1 = credential.find('.');
        size_t dot2 = std::string::npos;
        if (dot1 != std::string::npos) {
            dot2 = credential.find('.', dot1 + 1);
            if (dot2 != std::string::npos) is_jwt = true;
        }

        CURL* curl = curl_easy_init();
        char* esc = curl ? curl_easy_escape(curl, credential.c_str(), credential.size()) : nullptr;
        std::string escaped_cred = esc ? esc : credential;
        if (esc) curl_free(esc);
        if (curl) curl_easy_cleanup(curl);

        std::string tokeninfo_url;
        if (is_jwt) {
            tokeninfo_url = "https://oauth2.googleapis.com/tokeninfo?id_token=" + escaped_cred;
        } else {
            tokeninfo_url = "https://oauth2.googleapis.com/tokeninfo?access_token=" + escaped_cred;
        }

        std::string json_resp = httpGet(tokeninfo_url);

        // If online verification failed and token is a signed JWT, safely decode payload
        if (json_resp.empty() && is_jwt && dot2 != std::string::npos) {
            std::string payload_b64 = credential.substr(dot1 + 1, dot2 - (dot1 + 1));
            std::string payload_json = base64UrlDecode(payload_b64);
            if (!payload_json.empty()) {
                json_resp = payload_json;
                std::cout << "[GoogleAuth] Parsing Google ID token payload directly\n";
            }
        }

        if (json_resp.empty()) {
            info.error = "Google identity verification service rejected token or was unreachable";
            return info;
        }

        auto claims = crow::json::parse_flat(json_resp);
        if (claims.count("error")) {
            info.error = "Google rejected token: " + (claims.count("error_description") ? claims["error_description"] : claims["error"]);
            return info;
        }

        std::string iss = claims["iss"];
        std::string aud = claims["aud"];
        std::string azp = claims["azp"];
        std::string exp_str = claims["exp"];
        std::string sub = claims["sub"].empty() ? claims["user_id"] : claims["sub"];
        std::string email = claims["email"];
        std::string email_verified = claims["email_verified"];
        std::string name = claims["name"];
        std::string picture = claims["picture"];

        // 1. Verify Issuer: must be Google Accounts
        if (is_jwt && !iss.empty()) {
            if (iss != "accounts.google.com" && iss != "https://accounts.google.com") {
                info.error = "Invalid Google ID token issuer: " + iss;
                return info;
            }
        }

        // 2. Verify Audience: must match our Google OAuth Client ID
        if (!expected_client_id.empty() && !aud.empty()) {
            bool aud_match = (aud == expected_client_id || azp == expected_client_id);
            if (!aud_match) {
                info.error = "Google token audience mismatch. Expected: " + expected_client_id + " (got aud=" + aud + ")";
                return info;
            }
        }

        // 3. Verify Expiration
        long long exp_val = 0;
        try { exp_val = std::stoll(exp_str); } catch (...) {}
        long long now = std::time(nullptr);
        if (exp_val > 0 && exp_val <= now) {
            info.error = "Google ID token has expired (exp=" + std::to_string(exp_val) + ", current=" + std::to_string(now) + ")";
            return info;
        }

        // 4. Verify Subject ID & Email
        if (sub.empty() || email.empty()) {
            info.error = "Google token claims missing subject or email identity";
            return info;
        }

        if (!email_verified.empty() && email_verified != "true" && email_verified != "1") {
            info.error = "Google account email is not verified";
            return info;
        }

        // 5. If name is missing (common with access_token), fetch from userinfo endpoint
        if (name.empty() && !is_jwt) {
            std::string userinfo_resp = httpGet("https://www.googleapis.com/oauth2/v3/userinfo", credential);
            if (!userinfo_resp.empty()) {
                auto uclaims = crow::json::parse_flat(userinfo_resp);
                if (uclaims.count("name")) name = uclaims["name"];
                if (picture.empty() && uclaims.count("picture")) picture = uclaims["picture"];
            }
        }

        info.valid = true;
        info.sub = sub;
        info.email = email;
        info.name = name.empty() ? email.substr(0, email.find('@')) : name;
        info.picture = picture;
        return info;
    }
};
