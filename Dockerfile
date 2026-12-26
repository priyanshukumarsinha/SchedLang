FROM gcc:14 AS build
WORKDIR /src
COPY Makefile main.cpp ./
COPY lexer lexer
COPY parser parser
COPY scheduler scheduler
# -static puts everything the program needs inside it, so the final image can be empty
RUN make CXXFLAGS="-std=c++17 -O2 -Wall -Wextra -static"

# Only the program, the examples and the licence go into the final image
FROM scratch
COPY --from=build /src/build/schedlang /schedlang
COPY examples /examples
COPY LICENSE /LICENSE
WORKDIR /work
USER 65534:65534
ENTRYPOINT ["/schedlang"]
# Runs this example when no file is given
CMD ["/examples/missed.slang"]
