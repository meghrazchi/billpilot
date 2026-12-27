FROM eclipse-temurin:17-jdk AS builder
WORKDIR /app
COPY gradlew gradlew
COPY gradle gradle
COPY settings.gradle.kts settings.gradle.kts
COPY build.gradle.kts build.gradle.kts
COPY src src
RUN chmod +x gradlew && ./gradlew --no-daemon clean bootJar -x test

FROM eclipse-temurin:17-jre-noble
# heif-convert turns iPhone photos (HEIC) into JPEG
RUN apt-get update \
    && apt-get install -y --no-install-recommends libheif-examples libheif-plugin-libde265 \
    && rm -rf /var/lib/apt/lists/* \
    && useradd --system --uid 10001 billpilot \
    && install -d -o billpilot /data/uploads
WORKDIR /app
COPY --from=builder /app/build/libs/*.jar app.jar
ENV ATTACHMENTS_DIR=/data/uploads
VOLUME /data/uploads
USER billpilot
EXPOSE 8080
ENTRYPOINT ["java", "-jar", "app.jar"]
