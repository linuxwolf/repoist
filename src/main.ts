import { Command } from "commander";
import pkg from "../package.json" with { type: "json" };
import { RepoSetup } from "./repo.ts";

export function parseRepoSpec(spec: string): { name: string; owner?: string } {
  const parts = spec.split("/");
  const name = parts.length == 2 ? parts[1]! : parts[0]!;
  const owner = parts.length == 2 ? parts[0]! : undefined;
  return { name, owner };
}

export function buildCommand(): Command {
  const program = new Command()
    .name("repoist")
    .description("Opinionated repository setup")
    .version(pkg.version)
    .arguments("<repo>");

  program.action(async (repo: string) => {
    const { name, owner } = parseRepoSpec(repo);
    const setup = RepoSetup.open(name, owner);
    await setup.create();
  });

  return program;
}

if (import.meta.main) {
  await buildCommand().parseAsync();
}