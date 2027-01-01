import { afterEach, describe, it } from "bun:test";
import { expect } from "chai";
import sinon from "sinon";
import { buildCommand, parseRepoSpec, resolveVisibility } from "./cli.ts";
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

describe("resolveVisibility() tests", () => {
  it("is undefined without options", () => {
    expect(resolveVisibility({})).to.equal(undefined);
  });

  it("is undefined when visibility is set but not applied", () => {
    expect(resolveVisibility({ public: true })).to.equal(undefined);
    expect(resolveVisibility({ private: true })).to.equal(undefined);
  });

  it("maps --public --apply-visibility to false", () => {
    expect(resolveVisibility({ public: true, applyVisibility: true })).to
      .equal(false);
  });

  it("maps --private --apply-visibility to true", () => {
    expect(resolveVisibility({ private: true, applyVisibility: true })).to
      .equal(true);
  });

  it("errors with --apply-visibility alone", () => {
    expect(() => resolveVisibility({ applyVisibility: true }))
      .to.throw(/requires --public or --private/);
  });

  it("throws when --public and --private are combined", () => {
    expect(() => resolveVisibility({ public: true, private: true }))
      .to.throw(/mutually exclusive/);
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

  const env = process.env;

  afterEach(() => {
    sinon.restore();
    Object.defineProperty(process, "env", { value: env, configurable: true });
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
    Object.defineProperty(process, "env", {
      value: { ...process.env, GITHUB_TOKEN: "test-token" },
      configurable: true,
    });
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

  it("passes the resolved visibility to RepoSetup.open", async () => {
    const command = buildCommand();
    captureExit(command);
    Object.defineProperty(process, "env", {
      value: { ...process.env, GITHUB_TOKEN: "test-token" },
      configurable: true,
    });
    sinon.stub(RepoSetup.prototype, "create").resolves(undefined);
    const open = sinon.spy(RepoSetup, "open");

    await command.parseAsync(
      ["myrepo", "--public", "--apply-visibility"],
      { from: "user" },
    );

    expect(open.callCount).to.equal(1);
    expect(open.firstCall.args[3]).to.equal(false);
  });

  it("does not pass visibility without --apply-visibility", async () => {
    const command = buildCommand();
    captureExit(command);
    Object.defineProperty(process, "env", {
      value: { ...process.env, GITHUB_TOKEN: "test-token" },
      configurable: true,
    });
    sinon.stub(RepoSetup.prototype, "create").resolves(undefined);
    const open = sinon.spy(RepoSetup, "open");

    await command.parseAsync(["myrepo", "--public"], { from: "user" });

    expect(open.callCount).to.equal(1);
    expect(open.firstCall.args[3]).to.equal(undefined);
  });

  it("errors when --public and --private are combined", async () => {
    const command = buildCommand();
    const capture = captureExit(command);

    await command
      .parseAsync(["myrepo", "--public", "--private"], { from: "user" })
      .catch(() => {});
    expect(capture.exitCode).to.equal(1);
  });

  it("errors when --apply-visibility is given without --public or --private", async () => {
    const command = buildCommand();
    const capture = captureExit(command);

    await command
      .parseAsync(["myrepo", "--apply-visibility"], { from: "user" })
      .catch(() => {});
    expect(capture.exitCode).to.equal(1);
  });
});