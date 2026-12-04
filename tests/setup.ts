import "@testing-library/jest-dom/vitest";
import { resolve } from "node:path";

process.env.JWT_SECRET ??= "test-secret";
process.env.DATABASE_URL ??= `file:${resolve(process.cwd(), "prisma", "dev.db").replace(/\\/g, "/")}`;
