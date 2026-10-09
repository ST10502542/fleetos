import { z } from "zod";

const schema = z.object({
  DATABASE_URL: z.string().min(1).default("./data/fleetos.db"),
});

export const env = schema.parse({ ...process.env });
