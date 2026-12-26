# SchedLang behind a small web server, for Google Cloud Run
# It takes the C++ code from GitHub, so this folder is all that has to be sent
FROM gcc:14 AS build
ARG VERSION=main
RUN git clone https://github.com/priyanshukumarsinha/SchedLang.git /src
WORKDIR /src
RUN git checkout "$VERSION" && make CXXFLAGS="-std=c++17 -O2 -Wall -Wextra -static"

FROM node:22-slim
COPY --from=build /src/build/schedlang /schedlang
COPY --from=build /src/LICENSE /LICENSE
COPY server.js /server.js
USER node
CMD ["node", "/server.js"]
