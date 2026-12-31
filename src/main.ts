import { RepoSetup } from "./repo.ts";

async function main(args: string[]) {
  if (args.length < 1) {
    console.error("expected one argument for repo name");
    Deno.exit(1);
  }
  const spec = args[0].split("/");
  const name = spec.length == 2 ? spec[1] : spec[0];
  const owner: string | undefined = spec[1] || undefined;

  const repo = RepoSetup.open(name, owner);
  await repo.create();
}

// Learn more at https://docs.deno.com/runtime/manual/examples/module_metadata#concepts
if (import.meta.main) {
  await main(Deno.args);
}
