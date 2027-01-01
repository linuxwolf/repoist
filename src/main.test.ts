import { afterEach, describe, it } from "bun:test";
import { expect } from "chai";
import sinon from "sinon";
import { buildCommand, parseRepoSpec } from "./main.ts";
import { RepoSetup } from "./repo.ts";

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

  afterEach(() => {
    sinon.restore();
  });

  it("errors when the repo argument is missing", async () => {
    const command = buildCommand();
    const capture = captureExit(command);

    await command.parseAsync([], { from: "user" }).catch(() => {});
    expect(capture.exitCode).to.equal(1);
  });

  it("runs the action with the parsed repo spec", async () => {
    const command = buildCommand();
    captureExit(command);
    const create = sinon
      .stub(RepoSetup.prototype, "create")
      .resolves(undefined);
    const open = sinon.spy(RepoSetup, "open");

    await command.parseAsync(["myowner/myrepo"], { from: "user" });

    expect(open.callCount).to.equal(1);
    expect(open.firstCall.args[0]).to.equal("myrepo");
    expect(open.firstCall.args[1]).to.equal("myowner");
    expect(create.callCount).to.equal(1);
  });
});