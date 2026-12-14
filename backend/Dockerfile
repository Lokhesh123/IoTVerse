FROM maven:3.9-eclipse-temurin-17 AS build
WORKDIR /app
COPY . .
RUN mvn -B package
FROM docker:27-cli AS cli
FROM eclipse-temurin:17-jre
COPY --from=cli /usr/local/bin/docker /usr/local/bin/docker
COPY --from=build /app/target/iotverse-1.jar /app.jar
ENTRYPOINT ["java","-jar","/app.jar"]
