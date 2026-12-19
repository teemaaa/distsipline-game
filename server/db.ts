import { Pool } from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import ws from "ws";
import * as schema from "@shared/schema";
import dotenv from 'dotenv'
import type {User} from "@shared/schema";
import {users} from "@shared/schema";
import {eq} from "drizzle-orm";

dotenv.config()

// neonConfig.webSocketConstructor = ws;

if (!process.env.DATABASE_URL) {
  throw new Error(
    "DATABASE_URL must be set. Did you forget to provision a database?",
  );
}

export const pool = new Pool(
  process.env.DATABASE_URL
    ? { connectionString: process.env.DATABASE_URL }
    : {
        user: process.env.DATABASE_USER,
        host: process.env.DATABASE_HOST,
        database: process.env.DATABASE,
        password: process.env.DATABASE_PASSWORD,
        port: parseInt(process.env.DATABASE_PORT || "5432"),
      }
);

export const db = drizzle({ client: pool, schema });

const getUsers = async (): Promise<User | undefined> => {
  const [user] = await db.select().from(users).where(eq(users.id, 1));
  console.log (user);
}




