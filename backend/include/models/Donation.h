#pragma once
#include <string>

struct Donation {
    int         id = 0;
    int         donor_id = 0;
    std::string category;
    std::string food_title;
    std::string description;
    std::string food_type;
    double      quantity = 0.0;
    double      quantity_remaining = 0.0;
    std::string unit;
    std::string prep_time;
    std::string collection_deadline;
    std::string pickup_location;
    double      pickup_latitude = 0.0;
    double      pickup_longitude = 0.0;
    std::string delivery_preference;
    std::string additional_notes;
    std::string status;
    std::string created_at;
};

struct NgoRequestModel {
    int         id = 0;
    int         ngo_id = 0;
    std::string category;
    double      quantity = 0.0;
    double      quantity_remaining = 0.0;
    std::string unit;
    std::string urgency;
    int         recipient_count = 0;
    std::string delivery_preference;
    std::string location;
    double      latitude = 0.0;
    double      longitude = 0.0;
    std::string additional_notes;
    std::string status;
    std::string created_at;
};

struct AllocationModel {
    int         id = 0;
    int         donation_id = 0;
    int         request_id = 0;
    double      quantity_allocated = 0.0;
    std::string unit;
    std::string status;
    double      distance_km = 0.0;
    double      priority_score = 0.0;
    std::string created_at;
};

