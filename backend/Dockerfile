# Image of the API. From this folder: docker build -t pfe-tracker-api .

FROM eclipse-temurin:17-jdk AS build
WORKDIR /build
# The libraries first: they are downloaded again only when pom.xml changes.
COPY .mvn .mvn
COPY mvnw pom.xml ./
RUN sh ./mvnw --batch-mode --quiet dependency:go-offline
COPY src src
# The tests need Docker, which does not exist here: GitHub Actions runs them.
RUN sh ./mvnw --batch-mode --quiet -DskipTests package \
    && java -Djarmode=tools -jar target/*.jar extract --layers --destination layers --application-filename app.jar

FROM eclipse-temurin:17-jre
WORKDIR /app
# From the least to the most often changed: an update sends only the last layer.
COPY --from=build /build/layers/dependencies/ ./
COPY --from=build /build/layers/spring-boot-loader/ ./
COPY --from=build /build/layers/snapshot-dependencies/ ./
COPY --from=build /build/layers/application/ ./
# Someone who breaks into the application does not become administrator of the container.
RUN useradd --system --no-create-home api
USER api
# For a small server (512 MB, half a processor): half of the memory for the objects, the rest for what Java
# needs around them, and the quick compiler only, because it makes the start faster.
ENV JAVA_TOOL_OPTIONS="-XX:MaxRAMPercentage=50 -XX:+UseSerialGC -XX:TieredStopAtLevel=1 -XX:+ExitOnOutOfMemoryError"
EXPOSE 8090
ENTRYPOINT ["java", "-jar", "app.jar"]
