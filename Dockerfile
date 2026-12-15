FROM node:20-alpine AS site
WORKDIR /web
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY index.html vite.config.js ./
COPY public ./public
COPY src ./src
RUN npm run build

FROM eclipse-temurin:17-jdk-alpine AS floor
WORKDIR /srv
COPY server/ ./
RUN mkdir -p lib \
    && wget -q -O lib/mysql-connector-j.jar https://repo1.maven.org/maven2/com/mysql/mysql-connector-j/9.1.0/mysql-connector-j-9.1.0.jar \
    && wget -q -O lib/slf4j-api.jar https://repo1.maven.org/maven2/org/slf4j/slf4j-api/2.0.13/slf4j-api-2.0.13.jar \
    && wget -q -O lib/slf4j-nop.jar https://repo1.maven.org/maven2/org/slf4j/slf4j-nop/2.0.13/slf4j-nop-2.0.13.jar \
    && find src -name '*.java' > sources.txt \
    && javac -encoding UTF-8 -cp "lib/*" -d out @sources.txt \
    && rm sources.txt

FROM eclipse-temurin:17-jre-alpine
WORKDIR /srv
COPY --from=floor /srv/out ./out
COPY --from=floor /srv/lib ./lib
COPY --from=floor /srv/sql_web ./sql_web
COPY --from=floor /srv/seed ./seed
COPY --from=site /web/dist ./dist
ENV WEB_DIR=/srv/dist \
    SQL_DIR=/srv/sql_web \
    SEED_FILE=/srv/seed/web.json \
    API_PORT=8080
EXPOSE 8080
CMD ["java", "-XX:MaxRAMPercentage=50", "-cp", "out:lib/*", "lgp.api.ApiMain"]
