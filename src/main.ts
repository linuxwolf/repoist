import { buildCommand } from "./cli.ts";

if (import.meta.main) {
  await buildCommand().parseAsync();
}