import { describe, it } from "bun:test";
import { expect } from "chai";
import { buildCommand, parseRepoSpec } from "./main.ts";

describe("parseRepoSpec() tests", () => {
  it("parses a bare repo name", () => {
    expect(parseRepoSpec("myrepo").name).to.equal("myrepo");
    expect(parseRepoSpec("myrepo").owner).to.equal(undefined);
  });

  it("parses owner/repo", () => {
    expect(parseRepoSpec("myowner/myrepo")).to.deep.equal({
      name: "myrepo",
      owner: "myowner",
    });
  });
});

describe("buildCommand() tests", () => {
  function captureExit(command: ReturnType<typeof buildCommand>) {
    let exitCode: number | undefined;
    command.exitOverride((err) => {
      exitCode = err.exitCode ?? 1;
      throw err;
    });
    return {
      get exitCode() {
        return exitCode;
      },
    };
  }

  it("errors when the repo argument is missing", async () => {
    const command = buildCommand();
    const capture = captureExit(command);

    await command.parseAsync([], { from: "user" }).catch(() => {});
    expect(capture.exitCode).to.equal(1);
  });

  it("parses the repo argument", () => {
    const command = buildCommand();
    captureExit(command);

    const opts = command.parse(["myrepo"], { from: "user" });
    expect(opts.args).to.deep.equal(["myrepo"]);
  });
});