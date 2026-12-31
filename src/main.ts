import { RepoSetup } from "./repo.ts";

async function main(args: string[]) {
  const spec = args[0]?.split("/");
  if (!spec) {
    console.error("expected one argument for repo name");
    process.exit(1);
  }
  const name = spec.length == 2 ? spec[1]! : spec[0]!;
  const owner: string | undefined = spec[1] || undefined;

  const repo = RepoSetup.open(name, owner);
  await repo.create();
}

if (import.meta.main) {
  await main(Bun.argv.slice(2));
}
