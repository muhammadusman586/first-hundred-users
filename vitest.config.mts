import { defineConfig } from "vitest/config";

process.env.DATABASE_URL =
  process.env.TEST_DATABASE_URL ?? "postgres://localhost:5432/first_hundred_users_test";

export default defineConfig({
  resolve: { alias: { "@": new URL("./src", import.meta.url).pathname } },
  test: { testTimeout: 40000, fileParallelism: false },
});
