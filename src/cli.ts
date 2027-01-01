import { Command } from "commander";
import pkg from "../package.json" with { type: "json" };
import { RepoSetup } from "./repo.ts";

export function parseRepoSpec(spec: string): { name: string; owner?: string } {
  const parts = spec.split("/");
  const name = parts.length == 2 ? parts[1]! : parts[0]!;
  const owner = parts.length == 2 ? parts[0]! : undefined;
  return { name, owner };
}

export interface VisibilityOptions {
  public?: boolean;
  private?: boolean;
  applyVisibility?: boolean;
}

// Returns the visibility to apply, or undefined when visibility is not
// explicitly set (or set but not applied).
export function resolveVisibility(
  opts: VisibilityOptions,
): boolean | undefined {
  if (opts.public && opts.private) {
    throw new Error("--public and --private are mutually exclusive");
  }
  if (!opts.applyVisibility) return undefined;
  if (opts.public) return false;
  if (opts.private) return true;
  throw new Error("--apply-visibility requires --public or --private");
}

export function buildCommand(): Command {
  const program = new Command()
    .name("repoist")
    .description("Opinionated repository setup")
    .version(pkg.version)
    .arguments("<repo>")
    .option("--public", "set the repository to public")
    .option("--private", "set the repository to private (default)")
    .option(
      "--apply-visibility",
      "apply the explicitly set visibility (without this, visibility is not changed)",
    );

  program.action(async (repo: string, opts: VisibilityOptions) => {
    const { name, owner } = parseRepoSpec(repo);
    let visibility: boolean | undefined;
    try {
      visibility = resolveVisibility(opts);
    } catch (err) {
      program.error((err as Error).message);
    }
    const setup = RepoSetup.open(name, owner, undefined, visibility);
    await setup.create();
  });

  return program;
}