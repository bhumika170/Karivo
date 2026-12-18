#pragma once
#include <string>

struct User {
    int         id = 0;
    std::string email;
    std::string password_hash;
    std::string full_name;
    std::string role;                // 'donor' | 'ngo' | 'admin' | 'volunteer'
    std::string google_sub;
    std::string verification_status; // PENDING | UNDER_REVIEW | VERIFIED | REJECTED | RESTRICTED | SUSPENDED
    bool        profile_complete = false;
    bool        has_seen_story   = false;
    std::string created_at;
};

struct DonorProfile {
    int         id = 0;
    int         user_id = 0;
    std::string organization_name;
    std::string organization_type;
    std::string contact_number;
    std::string address;
    double      latitude = 0.0;
    double      longitude = 0.0;
    std::string fssai_license;
    std::string verification_status;
};

struct NgoProfile {
    int         id = 0;
    int         user_id = 0;
    std::string organization_name;
    std::string organization_type;
    std::string contact_number;
    std::string address;
    double      latitude = 0.0;
    double      longitude = 0.0;
    std::string registration_number;
    std::string verification_status;
};

