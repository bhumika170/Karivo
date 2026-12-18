#pragma once

#include <string>
#include <vector>
#include <unordered_map>
#include <functional>
#include <sstream>
#include <iostream>
#include <thread>
#include <mutex>
#include <atomic>
#include <regex>
#include <cstring>
#include <sys/socket.h>
#include <netinet/in.h>
#include <unistd.h>
#include <fcntl.h>

namespace crow {

enum class HTTPMethod {
    GET,
    POST,
    PUT,
    DELETE,
    PATCH,
    OPTIONS
};

inline std::string method_to_string(HTTPMethod m) {
    switch (m) {
        case HTTPMethod::GET: return "GET";
        case HTTPMethod::POST: return "POST";
        case HTTPMethod::PUT: return "PUT";
        case HTTPMethod::DELETE: return "DELETE";
        case HTTPMethod::PATCH: return "PATCH";
        case HTTPMethod::OPTIONS: return "OPTIONS";
    }
    return "GET";
}

inline HTTPMethod string_to_method(const std::string& s) {
    if (s == "POST") return HTTPMethod::POST;
    if (s == "PUT") return HTTPMethod::PUT;
    if (s == "DELETE") return HTTPMethod::DELETE;
    if (s == "PATCH") return HTTPMethod::PATCH;
    if (s == "OPTIONS") return HTTPMethod::OPTIONS;
    return HTTPMethod::GET;
}

// ─── Minimal JSON Support ───────────────────────────────────────────────────
namespace json {

class wvalue {
public:
    enum class Type { Null, String, Number, Boolean, Object, Array };

    Type type = Type::Null;
    std::string s_val;
    double n_val = 0.0;
    bool b_val = false;
    std::vector<std::pair<std::string, wvalue>> o_val;
    std::vector<wvalue> a_val;

    wvalue() : type(Type::Null) {}
    explicit wvalue(Type t) : type(t) {}
    wvalue(const char* s) : type(Type::String), s_val(s ? s : "") {}
    wvalue(const std::string& s) : type(Type::String), s_val(s) {}
    wvalue(int n) : type(Type::Number), n_val(static_cast<double>(n)) {}
    wvalue(long long n) : type(Type::Number), n_val(static_cast<double>(n)) {}
    wvalue(double n) : type(Type::Number), n_val(n) {}
    wvalue(bool b) : type(Type::Boolean), b_val(b) {}

    wvalue& operator[](const std::string& key) {
        if (type != Type::Object) {
            type = Type::Object;
            o_val.clear();
        }
        for (auto& p : o_val) {
            if (p.first == key) return p.second;
        }
        o_val.emplace_back(key, wvalue());
        return o_val.back().second;
    }

    wvalue& operator[](size_t idx) {
        if (type != Type::Array) {
            type = Type::Array;
            a_val.clear();
        }
        if (idx >= a_val.size()) {
            a_val.resize(idx + 1);
        }
        return a_val[idx];
    }

    std::string dump() const {
        std::ostringstream oss;
        switch (type) {
            case Type::Null:
                oss << "null";
                break;
            case Type::String:
                oss << "\"";
                for (char c : s_val) {
                    if (c == '"') oss << "\\\"";
                    else if (c == '\\') oss << "\\\\";
                    else if (c == '\n') oss << "\\n";
                    else if (c == '\r') oss << "\\r";
                    else if (c == '\t') oss << "\\t";
                    else oss << c;
                }
                oss << "\"";
                break;
            case Type::Number: {
                if (std::floor(n_val) == n_val) {
                    oss << static_cast<long long>(n_val);
                } else {
                    oss << n_val;
                }
                break;
            }
            case Type::Boolean:
                oss << (b_val ? "true" : "false");
                break;
            case Type::Object:
                oss << "{";
                for (size_t i = 0; i < o_val.size(); ++i) {
                    oss << "\"" << o_val[i].first << "\":" << o_val[i].second.dump();
                    if (i + 1 < o_val.size()) oss << ",";
                }
                oss << "}";
                break;
            case Type::Array:
                oss << "[";
                for (size_t i = 0; i < a_val.size(); ++i) {
                    oss << a_val[i].dump();
                    if (i + 1 < a_val.size()) oss << ",";
                }
                oss << "]";
                break;
        }
        return oss.str();
    }
};

inline std::unordered_map<std::string, std::string> parse_flat(const std::string& raw) {
    std::unordered_map<std::string, std::string> res;
    std::regex kv_regex(R"pattern("([^"]+)"\s*:\s*(?:"([^"]*)"|(-?\d+(?:\.\d+)?|true|false|null)))pattern");
    auto words_begin = std::sregex_iterator(raw.begin(), raw.end(), kv_regex);
    auto words_end = std::sregex_iterator();
    for (std::sregex_iterator i = words_begin; i != words_end; ++i) {
        std::smatch match = *i;
        std::string key = match[1].str();
        std::string val = match[2].matched ? match[2].str() : match[3].str();
        res[key] = val;
    }
    return res;
}

} // namespace json

// ─── HTTP Request ───────────────────────────────────────────────────────────
struct request {
    HTTPMethod method = HTTPMethod::GET;
    std::string url;
    std::string path;
    std::string body;
    std::unordered_map<std::string, std::string> headers;
    std::unordered_map<std::string, std::string> params;

    std::string get_header_value(const std::string& key) const {
        for (const auto& [k, v] : headers) {
            if (strcasecmp(k.c_str(), key.c_str()) == 0) return v;
        }
        return "";
    }
};

// ─── HTTP Response ──────────────────────────────────────────────────────────
struct response {
    int code = 200;
    std::string body;
    std::unordered_map<std::string, std::string> headers;

    response() : code(200) { init_defaults(); }
    response(int c) : code(c) { init_defaults(); }
    response(const char* b) : code(200), body(b ? b : "") { init_defaults(); }
    response(const std::string& b) : code(200), body(b) { init_defaults(); }
    response(int c, const char* b) : code(c), body(b ? b : "") { init_defaults(); }
    response(int c, const std::string& b) : code(c), body(b) { init_defaults(); }
    response(const json::wvalue& j) : code(200), body(j.dump()) {
        init_defaults();
        headers["Content-Type"] = "application/json";
    }
    response(int c, const json::wvalue& j) : code(c), body(j.dump()) {
        init_defaults();
        headers["Content-Type"] = "application/json";
    }

    void set_header(const std::string& k, const std::string& v) {
        headers[k] = v;
    }

private:
    void init_defaults() {
        headers["Content-Type"] = "application/json";
        headers["Access-Control-Allow-Origin"] = "*";
        headers["Access-Control-Allow-Methods"] = "GET, POST, PUT, DELETE, PATCH, OPTIONS";
        headers["Access-Control-Allow-Headers"] = "Content-Type, Authorization, X-Requested-With";
    }
};

// ─── Dynamic Route Handler ──────────────────────────────────────────────────
class RouteRule {
public:
    using Handler = std::function<response(const request&)>;

    RouteRule(const std::string& path_pattern) : pattern_(path_pattern) {
        std::string rx = "^" + path_pattern + "$";
        rx = std::regex_replace(rx, std::regex(R"(<int>|<string>|<path>)"), "([^/]+)");
        regex_ = std::regex(rx);
    }

    RouteRule& methods(HTTPMethod m) {
        allowed_methods_.push_back(m);
        return *this;
    }

    template <typename... Args>
    RouteRule& methods(HTTPMethod m, Args... args) {
        allowed_methods_.push_back(m);
        methods(args...);
        return *this;
    }

    void operator()(Handler h) {
        handler_ = h;
    }

    bool matches(const std::string& path, HTTPMethod method, std::vector<std::string>& path_params) const {
        if (method != HTTPMethod::OPTIONS) {
            bool method_ok = allowed_methods_.empty();
            for (auto m : allowed_methods_) {
                if (m == method) { method_ok = true; break; }
            }
            if (!method_ok) return false;
        }

        std::smatch m;
        if (std::regex_match(path, m, regex_)) {
            path_params.clear();
            for (size_t i = 1; i < m.size(); ++i) {
                path_params.push_back(m[i].str());
            }
            return true;
        }
        return false;
    }

    response handle(const request& req) const {
        if (handler_) return handler_(req);
        return response(404, "{\"error\":\"Not Found\"}");
    }

    const std::string& pattern() const { return pattern_; }

private:
    std::string pattern_;
    std::regex regex_;
    std::vector<HTTPMethod> allowed_methods_;
    Handler handler_;
};

// ─── SimpleApp (Crow Engine) ────────────────────────────────────────────────
class SimpleApp {
public:
    SimpleApp() = default;

    RouteRule& route_dynamic(const std::string& rule) {
        routes_.emplace_back(std::make_unique<RouteRule>(rule));
        return *routes_.back();
    }

    SimpleApp& port(uint16_t p) {
        port_ = p;
        return *this;
    }

    SimpleApp& multithreaded() {
        return *this;
    }

    void run() {
        int server_fd = socket(AF_INET, SOCK_STREAM, 0);
        if (server_fd < 0) {
            std::cerr << "[Crow] Failed to create socket\n";
            return;
        }

        int opt = 1;
        setsockopt(server_fd, SOL_SOCKET, SO_REUSEADDR, &opt, sizeof(opt));

        sockaddr_in address{};
        address.sin_family = AF_INET;
        address.sin_addr.s_addr = INADDR_ANY;
        address.sin_port = htons(port_);

        if (bind(server_fd, (struct sockaddr*)&address, sizeof(address)) < 0) {
            std::cerr << "[Crow] Bind failed on port " << port_ << "\n";
            close(server_fd);
            return;
        }

        if (listen(server_fd, 64) < 0) {
            std::cerr << "[Crow] Listen failed\n";
            close(server_fd);
            return;
        }

        std::cout << "[Crow] Server running on http://0.0.0.0:" << port_ << "\n";
        running_ = true;

        while (running_) {
            sockaddr_in client_addr{};
            socklen_t addrlen = sizeof(client_addr);
            int client_socket = accept(server_fd, (struct sockaddr*)&client_addr, &addrlen);
            if (client_socket < 0) {
                if (!running_) break;
                continue;
            }

            std::thread([this, client_socket]() {
                handle_client(client_socket);
            }).detach();
        }

        close(server_fd);
    }

    void stop() {
        running_ = false;
    }

private:
    void handle_client(int sock) {
        char buffer[8192];
        std::string raw_request;
        ssize_t bytes_read = 0;

        while ((bytes_read = recv(sock, buffer, sizeof(buffer) - 1, 0)) > 0) {
            buffer[bytes_read] = '\0';
            raw_request.append(buffer, bytes_read);
            if (raw_request.find("\r\n\r\n") != std::string::npos) {
                auto cl_pos = raw_request.find("Content-Length:");
                if (cl_pos == std::string::npos) cl_pos = raw_request.find("content-length:");
                if (cl_pos != std::string::npos) {
                    size_t body_start = raw_request.find("\r\n\r\n") + 4;
                    size_t cl_end = raw_request.find("\r\n", cl_pos);
                    int cl = std::stoi(raw_request.substr(cl_pos + 15, cl_end - (cl_pos + 15)));
                    while (raw_request.size() < body_start + cl) {
                        ssize_t more = recv(sock, buffer, sizeof(buffer) - 1, 0);
                        if (more <= 0) break;
                        raw_request.append(buffer, more);
                    }
                }
                break;
            }
        }

        if (raw_request.empty()) {
            close(sock);
            return;
        }

        request req = parse_request(raw_request);
        response resp;

        if (req.method == HTTPMethod::OPTIONS) {
            resp = response(204, "");
        } else {
            bool matched = false;
            std::vector<std::string> path_params;
            for (const auto& r : routes_) {
                if (r->matches(req.path, req.method, path_params)) {
                    for (size_t i = 0; i < path_params.size(); ++i) {
                        req.params["param" + std::to_string(i)] = path_params[i];
                    }
                    resp = r->handle(req);
                    matched = true;
                    break;
                }
            }
            if (!matched) {
                json::wvalue not_found;
                not_found["error"] = "Endpoint not found: " + req.path;
                resp = response(404, not_found);
            }
        }

        std::string http_resp = build_response(resp);
        send(sock, http_resp.c_str(), http_resp.size(), 0);
        close(sock);
    }

    request parse_request(const std::string& raw) {
        request req;
        std::istringstream stream(raw);
        std::string line;

        if (std::getline(stream, line)) {
            if (!line.empty() && line.back() == '\r') line.pop_back();
            std::istringstream first_line(line);
            std::string method_str, url_str, version;
            first_line >> method_str >> url_str >> version;
            req.method = string_to_method(method_str);
            req.url = url_str;

            auto qm = url_str.find('?');
            if (qm != std::string::npos) {
                req.path = url_str.substr(0, qm);
                std::string q = url_str.substr(qm + 1);
                std::istringstream qstream(q);
                std::string pair;
                while (std::getline(qstream, pair, '&')) {
                    auto eq = pair.find('=');
                    if (eq != std::string::npos) {
                        req.params[pair.substr(0, eq)] = pair.substr(eq + 1);
                    }
                }
            } else {
                req.path = url_str;
            }
        }

        while (std::getline(stream, line) && line != "\r" && !line.empty()) {
            if (line.back() == '\r') line.pop_back();
            auto colon = line.find(':');
            if (colon != std::string::npos) {
                std::string key = line.substr(0, colon);
                std::string val = line.substr(colon + 1);
                while (!val.empty() && val.front() == ' ') val.erase(val.begin());
                req.headers[key] = val;
            }
        }

        size_t body_pos = raw.find("\r\n\r\n");
        if (body_pos != std::string::npos) {
            req.body = raw.substr(body_pos + 4);
        }
        return req;
    }

    std::string build_response(const response& resp) {
        std::ostringstream oss;
        oss << "HTTP/1.1 " << resp.code << " ";
        switch (resp.code) {
            case 200: oss << "OK"; break;
            case 201: oss << "Created"; break;
            case 204: oss << "No Content"; break;
            case 400: oss << "Bad Request"; break;
            case 401: oss << "Unauthorized"; break;
            case 403: oss << "Forbidden"; break;
            case 404: oss << "Not Found"; break;
            case 409: oss << "Conflict"; break;
            case 500: oss << "Internal Server Error"; break;
            default: oss << "Status"; break;
        }
        oss << "\r\n";

        for (const auto& [k, v] : resp.headers) {
            oss << k << ": " << v << "\r\n";
        }
        oss << "Content-Length: " << resp.body.size() << "\r\n";
        oss << "Connection: close\r\n\r\n";
        oss << resp.body;
        return oss.str();
    }

    uint16_t port_ = 8080;
    std::atomic<bool> running_{false};
    std::vector<std::unique_ptr<RouteRule>> routes_;
};

} // namespace crow

#define CROW_ROUTE(app, url) app.route_dynamic(url)
