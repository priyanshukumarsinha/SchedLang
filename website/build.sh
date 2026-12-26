#!/bin/sh
# Gets the website ready: builds SchedLang from the code in this repository,
# then saves its answers for the animations. Needs Linux, g++, make and Node
set -e
cd "$(dirname "$0")"
# -static puts everything the program needs inside it, so it runs on a server without a C++ library
make -C .. BUILD_DIR=build/website CXXFLAGS="-std=c++17 -O2 -Wall -Wextra -static -s"
cp ../build/website/schedlang schedlang
node record.js
