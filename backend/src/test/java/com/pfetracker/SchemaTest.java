package com.pfetracker;

import static org.assertj.core.api.Assertions.assertThat;

import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.Statement;
import java.util.List;
import java.util.stream.Stream;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.testcontainers.containers.Container.ExecResult;
import org.testcontainers.postgresql.PostgreSQLContainer;

/**
 * Flyway's V1 must create exactly the tables that Prisma created, otherwise existing data would not fit.
 * Starting the application also makes Hibernate check every entity against these tables.
 */
@SpringBootTest
@Import(TestDatabase.class)
class SchemaTest {

    private static final Path PRISMA_MIGRATIONS = Path.of("..", "prisma", "migrations");

    @Autowired
    PostgreSQLContainer postgres;

    @Test
    void flywayBaselineEqualsPrismaMigrations() throws Exception {
        exec("createdb", "-U", postgres.getUsername(), "prisma_made");
        String url = postgres.getJdbcUrl().replace("/" + postgres.getDatabaseName(), "/prisma_made");
        try (Connection connection =
                        DriverManager.getConnection(url, postgres.getUsername(), postgres.getPassword());
                Statement statement = connection.createStatement();
                Stream<Path> folders = Files.list(PRISMA_MIGRATIONS)) {
            List<Path> migrations = folders.filter(Files::isDirectory).sorted().toList();
            assertThat(migrations).hasSize(11);
            for (Path migration : migrations) {
                statement.execute(Files.readString(migration.resolve("migration.sql")));
            }
        }

        // A fresh database with V1 only: later Flyway migrations may add tables.
        exec("createdb", "-U", postgres.getUsername(), "flyway_made");
        try (Connection connection = DriverManager.getConnection(
                        url.replace("prisma_made", "flyway_made"), postgres.getUsername(), postgres.getPassword());
                Statement statement = connection.createStatement()) {
            statement.execute(Files.readString(
                    Path.of("src", "main", "resources", "db", "migration", "V1__baseline.sql")));
        }

        assertThat(structure("flyway_made")).isEqualTo(structure("prisma_made"));
    }

    private String structure(String database) throws Exception {
        String dump = exec(
                "pg_dump", "-U", postgres.getUsername(), "--schema-only", "--no-owner", "--no-privileges", database);
        assertThat(dump).contains("CREATE TABLE public.\"Application\"");
        // pg_dump writes a random key on the lines that start with a backslash.
        return dump.lines().filter(line -> !line.startsWith("\\")).reduce("", (a, b) -> a + b + "\n");
    }

    private String exec(String... command) throws Exception {
        ExecResult result = postgres.execInContainer(command);
        assertThat(result.getExitCode()).as(result.getStderr()).isZero();
        return result.getStdout();
    }
}
