CXX ?= g++
CXXFLAGS ?= -std=c++17 -O2 -Wall -Wextra
BUILD_DIR = build
TARGET = $(BUILD_DIR)/schedlang

SRCS = main.cpp lexer/lexer.cpp parser/parser.cpp scheduler/scheduler.cpp
OBJS = $(SRCS:%.cpp=$(BUILD_DIR)/%.o)

all: $(TARGET)

# Build Executable
$(TARGET): $(OBJS)
	$(CXX) $(CXXFLAGS) -o $@ $^

# Every .cpp becomes a .o in build/. -MMD also writes down which headers it uses,
# so changing a header rebuilds the right files
$(BUILD_DIR)/%.o: %.cpp
	@mkdir -p $(dir $@)
	$(CXX) $(CXXFLAGS) -MMD -I. -c $< -o $@

-include $(OBJS:.o=.d)

# Build, then run every check
test: $(TARGET)
	python3 tests/run.py $(TARGET)

clean:
	rm -rf $(BUILD_DIR)

.PHONY: all test clean
