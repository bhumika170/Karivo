cmake_minimum_required(VERSION 3.14)
project(FoodShareBackend LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)

set(CMAKE_BUILD_WITH_INSTALL_RPATH TRUE)
set(CMAKE_INSTALL_RPATH "/usr/local/mysql/lib;/opt/homebrew/opt/openssl@3/lib")

set(OPENSSL_DIR "/opt/homebrew/opt/openssl@3")
set(MYSQL_DIR "/usr/local/mysql")

include_directories(
    include
    ${MYSQL_DIR}/include
    ${OPENSSL_DIR}/include
)

link_directories(
    ${MYSQL_DIR}/lib
    ${OPENSSL_DIR}/lib
)

add_executable(server src/main.cpp)

target_link_libraries(server PRIVATE
    mysqlclient
    ${OPENSSL_DIR}/lib/libssl.dylib
    ${OPENSSL_DIR}/lib/libcrypto.dylib
    curl
    pthread
)
