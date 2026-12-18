#pragma once
#include <mysql.h>
#include <string>
#include <stdexcept>
#include <iostream>
#include <vector>
#include <memory>
#include <mutex>
#include <fstream>
#include <sstream>

class Database {
public:
    static Database& instance() {
        static Database inst;
        return inst;
    }

    MYSQL* conn() { return conn_; }

    void connect(const std::string& host, const std::string& user,
                 const std::string& password, const std::string& db,
                 unsigned int port = 3306)
    {
        std::lock_guard<std::mutex> lock(mutex_);
        if (conn_) {
            mysql_close(conn_);
            conn_ = nullptr;
        }

        conn_ = mysql_init(nullptr);
        if (!conn_) {
            throw std::runtime_error("mysql_init failed");
        }

        bool reconnect = true;
        mysql_options(conn_, MYSQL_OPT_RECONNECT, &reconnect);

        bool connected = false;
        std::string first_err;

        if (mysql_real_connect(conn_, host.c_str(), user.c_str(),
                                password.c_str(), db.c_str(), port,
                                nullptr, 0))
        {
            connected = true;
        } else {
            first_err = mysql_error(conn_);
            std::string alt_host = (host == "127.0.0.1") ? "localhost" : (host == "localhost" ? "127.0.0.1" : "");
            if (!alt_host.empty()) {
                if (mysql_real_connect(conn_, alt_host.c_str(), user.c_str(),
                                       password.c_str(), db.c_str(), port,
                                       nullptr, 0)) {
                    connected = true;
                }
            }
        }

        if (!connected) {
            std::string err = mysql_error(conn_);
            if (err.empty()) err = first_err;

            // If error is unknown database, create it and select it
            if (err.find("Unknown database") != std::string::npos || mysql_errno(conn_) == 1049) {
                if (mysql_real_connect(conn_, host.c_str(), user.c_str(), password.c_str(), nullptr, port, nullptr, 0) ||
                    mysql_real_connect(conn_, "localhost", user.c_str(), password.c_str(), nullptr, port, nullptr, 0)) {
                    std::string create_q = "CREATE DATABASE IF NOT EXISTS `" + db + "` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci";
                    mysql_query(conn_, create_q.c_str());
                    if (mysql_select_db(conn_, db.c_str()) == 0) {
                        connected = true;
                    }
                }
            }

            if (!connected) {
                mysql_close(conn_);
                conn_ = nullptr;
                throw std::runtime_error("MySQL connection failed: " + err);
            }
        }

        mysql_set_character_set(conn_, "utf8mb4");
        std::cout << "[DB] Connected to MySQL database '" << db << "' at " << host << ":" << port << std::endl;

        ensureSchema();
    }

    void ensureSchema() {
        if (!conn_) return;
        if (mysql_query(conn_, "SHOW TABLES LIKE 'users'")) return;
        auto* res = mysql_store_result(conn_);
        bool has_users = (res && mysql_num_rows(res) > 0);
        if (res) mysql_free_result(res);
        if (has_users) return;

        std::cout << "[DB] Initializing database schema from database/schema.sql...\n";
        std::vector<std::string> paths = {"database/schema.sql", "../database/schema.sql"};
        for (const auto& p : paths) {
            std::ifstream f(p);
            if (!f.is_open()) continue;
            std::string sql((std::istreambuf_iterator<char>(f)), std::istreambuf_iterator<char>());
            size_t pos = 0;
            while ((pos = sql.find(';')) != std::string::npos) {
                std::string stmt = sql.substr(0, pos);
                sql.erase(0, pos + 1);
                size_t s = stmt.find_first_not_of(" \t\r\n");
                if (s == std::string::npos || stmt.substr(s, 2) == "--") continue;
                mysql_query(conn_, stmt.c_str());
            }
            std::cout << "[DB] Database tables initialized successfully!\n";
            break;
        }
    }

    ~Database() {
        if (conn_) {
            mysql_close(conn_);
            conn_ = nullptr;
        }
    }

    void exec(const std::string& sql) {
        std::lock_guard<std::mutex> lock(mutex_);
        if (!conn_) throw std::runtime_error("Database not connected");
        if (mysql_query(conn_, sql.c_str())) {
            throw std::runtime_error(std::string("MySQL exec error: ") + mysql_error(conn_) + " | SQL: " + sql);
        }
    }

    MYSQL_RES* query(const std::string& sql) {
        std::lock_guard<std::mutex> lock(mutex_);
        if (!conn_) throw std::runtime_error("Database not connected");
        if (mysql_query(conn_, sql.c_str())) {
            throw std::runtime_error(std::string("MySQL query error: ") + mysql_error(conn_) + " | SQL: " + sql);
        }
        return mysql_store_result(conn_);
    }

    long long lastInsertId() {
        std::lock_guard<std::mutex> lock(mutex_);
        return conn_ ? mysql_insert_id(conn_) : 0;
    }

    std::string escape(const std::string& s) {
        std::lock_guard<std::mutex> lock(mutex_);
        if (!conn_) return s;
        std::string out(s.size() * 2 + 1, '\0');
        unsigned long len = mysql_real_escape_string(conn_, &out[0], s.c_str(), s.size());
        out.resize(len);
        return out;
    }

    void beginTransaction() { exec("START TRANSACTION"); }
    void commit()           { exec("COMMIT"); }
    void rollback()         { exec("ROLLBACK"); }

private:
    Database() : conn_(nullptr) {}
    Database(const Database&) = delete;
    Database& operator=(const Database&) = delete;

    MYSQL* conn_;
    std::mutex mutex_;
};

