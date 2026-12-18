CXX ?= clang++

OPENSSL_DIR = /opt/homebrew/opt/openssl@3
MYSQL_DIR   = /usr/local/mysql

CXXFLAGS = -std=c++17 -Wall -Wextra -O2 \
           -Iinclude \
           -I$(MYSQL_DIR)/include \
           -I$(OPENSSL_DIR)/include

LDFLAGS = -L$(MYSQL_DIR)/lib -lmysqlclient \
          -Wl,-rpath,$(MYSQL_DIR)/lib \
          -Wl,-rpath,$(OPENSSL_DIR)/lib \
          $(OPENSSL_DIR)/lib/libssl.dylib \
          $(OPENSSL_DIR)/lib/libcrypto.dylib \
          -lcurl \
          -lpthread

TARGET = server
SRCS = src/main.cpp
OBJS = $(SRCS:.cpp=.o)

all: $(TARGET)

$(TARGET): $(SRCS)
	$(CXX) $(CXXFLAGS) -o $(TARGET) $(SRCS) $(LDFLAGS)

clean:
	rm -f $(TARGET) src/*.o

.PHONY: all clean
