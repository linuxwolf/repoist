import { afterEach, beforeEach, describe, it } from "bun:test";
import { Octokit, RequestError } from "octokit";
import { expect } from "chai";
import sinon from "sinon";
import { internals, RepoSetup } from "./repo.ts";
import { Ruleset } from "./ruleset.ts";

/* eslint-disable @typescript-eslint/no-explicit-any */

function stubRepos(obj: any, methodName: string, impl: () => any) {
  return sinon.stub(obj, methodName).callsFake(() => impl());
}

function stubUsers(obj: any, methodName: string, impl: () => any) {
  return sinon.stub(obj, methodName).callsFake(() => impl());
}

function buildClient() {
  return new Octokit();
}

function buildError404(): RequestError {
  return new RequestError(
    "Not Found",
    404,
    { request: { url: "/repos/owner/repo", headers: {} } } as any,
  );
}

const error404 = buildError404();

const error500 = new RequestError(
  "Internal Error",
  500,
  { request: { url: "/repos/owner/repo", headers: {} } } as any,
);

function stubExit() {
  return sinon.stub(process, "exit").callsFake((code?: string | number | null) => {
    throw new Error(`process.exit(${code})`);
  });
}

function stubRuleset(mockImpl: {
  get?: () => Promise<any>;
  create?: () => Promise<void>;
  update?: () => Promise<void>;
}) {
  const MockRuleset = function (this: any) {
    return mockImpl;
  };
  MockRuleset.prototype = Ruleset.prototype;
  const orig = internals.Ruleset;
  internals.Ruleset = MockRuleset as any;
  return {
    restore: () => {
      internals.Ruleset = orig;
    },
  };
}

// -- Constructor --

describe("RepoSetup.constructor tests", () => {
  const client = buildClient();

  it("sets repo and owner", () => {
    const rs = new RepoSetup(client, "myrepo", "myowner");
    expect(rs.repo).to.equal("myrepo");
    expect(rs.owner).to.equal("myowner");
  });

  it("owner is optional", () => {
    const rs = new RepoSetup(client, "myrepo");
    expect(rs.repo).to.equal("myrepo");
    expect(rs.owner).to.equal(undefined);
  });
});

// -- open() --

describe("RepoSetup.open() tests", () => {
  const env = process.env;

  afterEach(() => {
    sinon.restore();
    Object.defineProperty(process, "env", { value: env, configurable: true });
  });

  it("returns RepoSetup instance", () => {
    const rs = RepoSetup.open("myrepo", "myowner", "test-token");
    expect(rs).to.be.instanceOf(RepoSetup);
    expect(rs.owner).to.equal("myowner");
    expect(rs.repo).to.equal("myrepo");
  });

  it("without owner", () => {
    const rs = RepoSetup.open("myrepo", undefined, "test-token");
    expect(rs).to.be.instanceOf(RepoSetup);
    expect(rs.owner).to.equal(undefined);
    expect(rs.repo).to.equal("myrepo");
  });

  it("uses env var REPOIST_GITHUB_TOKEN when auth is missing", () => {
    Object.defineProperty(process, "env", {
      value: { REPOIST_GITHUB_TOKEN: "env-provided-token" },
      configurable: true,
    });

    const rs = RepoSetup.open("myrepo");
    expect(rs).to.be.instanceOf(RepoSetup);
    expect(rs.repo).to.equal("myrepo");
    expect(rs.owner).to.equal(undefined);
  });

  it("uses fallback env var GITHUB_TOKEN when auth is missing", () => {
    Object.defineProperty(process, "env", {
      value: { GITHUB_TOKEN: "fallback-token" },
      configurable: true,
    });

    const rs = RepoSetup.open("myrepo");
    expect(rs).to.be.instanceOf(RepoSetup);
    expect(rs.owner).to.equal(undefined);
    expect(rs.repo).to.equal("myrepo");
  });

  it("falls back to gh auth token when env vars are missing", () => {
    Object.defineProperty(process, "env", { value: {}, configurable: true });
    const spawn = sinon.stub(Bun, "spawnSync").callsFake(() => ({
      exitCode: 0,
      stdout: new TextEncoder().encode("gh-token\n"),
    }) as any);

    const rs = RepoSetup.open("myrepo");
    expect(rs).to.be.instanceOf(RepoSetup);
    expect(rs.repo).to.equal("myrepo");
    expect(spawn.callCount).to.equal(1);
    expect(spawn.firstCall.args[0]).to.deep.equal(["gh", "auth", "token"]);
  });

  it("throws when no token is available from env or gh", () => {
    Object.defineProperty(process, "env", { value: {}, configurable: true });
    sinon.stub(Bun, "spawnSync").callsFake(() => ({
      exitCode: 1,
      stdout: new TextEncoder().encode(""),
    }) as any);

    expect(() => RepoSetup.open("myrepo")).to.throw(/no GitHub token/);
  });
});

// -- create() --

describe("RepoSetup.create() tests", () => {
  beforeEach(() => {
    stubExit();
  });

  afterEach(() => {
    sinon.restore();
  });

  it("creates user repo when it does not exist", async () => {
    const client = buildClient();
    const mockRulesetInstance = {
      get: sinon.spy(() => Promise.resolve(undefined)),
      create: sinon.spy(() => Promise.resolve()),
      update: sinon.spy(() => Promise.resolve()),
    };

    const stubGet = stubRepos(client.rest.repos, "get", () => {
      throw error404;
    });
    const stubAuth = stubUsers(
      client.rest.users,
      "getAuthenticated",
      () => Promise.resolve({ data: { login: "testuser" } }),
    );
    const stubCreate = stubRepos(
      client.rest.repos,
      "createForAuthenticatedUser",
      () => Promise.resolve({ data: { name: "myrepo" } }),
    );
    const rulesetStub = stubRuleset(mockRulesetInstance);

    await new RepoSetup(client, "myrepo").create();

    expect(stubCreate.callCount).to.equal(1);
    const params = stubCreate.firstCall.args[0] as any;
    expect(params.name).to.equal("myrepo");
    expect(params.private).to.equal(true);

    expect(stubGet.callCount).to.equal(1);
    expect(stubAuth.callCount).to.equal(2);
    rulesetStub.restore();
  });

  it("skips repo creation when repo exists", async () => {
    const client = buildClient();
    const mockRulesetInstance = {
      get: sinon.spy(() => Promise.resolve(undefined)),
      create: sinon.spy(() => Promise.resolve()),
      update: sinon.spy(() => Promise.resolve()),
    };

    const stubGet = stubRepos(
      client.rest.repos,
      "get",
      () => Promise.resolve({ data: { name: "myrepo" } }),
    );
    const stubCreate = stubRepos(
      client.rest.repos,
      "createForAuthenticatedUser",
      () => Promise.resolve({ data: { name: "myrepo" } }),
    );
    const stubUpdate = stubRepos(client.rest.repos, "update", () =>
      Promise.resolve({ data: { name: "myrepo" } }));
    const rulesetStub = stubRuleset(mockRulesetInstance);

    await new RepoSetup(client, "myrepo", "someowner").create();

    expect(stubGet.callCount).to.equal(1);
    expect(stubCreate.callCount).to.equal(0);
    expect(stubUpdate.callCount).to.equal(1);
    const params = stubUpdate.firstCall.args[0] as any;
    expect(params.owner).to.equal("someowner");
    expect(params.repo).to.equal("myrepo");
    expect(params.allow_auto_merge).to.equal(true);
    expect("private" in params).to.equal(false);
    rulesetStub.restore();
  });

  it("applies explicit visibility on update", async () => {
    const client = buildClient();
    const mockRulesetInstance = {
      get: sinon.spy(() => Promise.resolve(undefined)),
      create: sinon.spy(() => Promise.resolve()),
      update: sinon.spy(() => Promise.resolve()),
    };

    stubRepos(
      client.rest.repos,
      "get",
      () => Promise.resolve({ data: { name: "myrepo" } }),
    );
    const stubUpdate = stubRepos(client.rest.repos, "update", () =>
      Promise.resolve({ data: { name: "myrepo" } }));
    const rulesetStub = stubRuleset(mockRulesetInstance);

    await new RepoSetup(client, "myrepo", "someowner", false).create();

    const params = stubUpdate.firstCall.args[0] as any;
    expect(params.private).to.equal(false);
    rulesetStub.restore();
  });

  it("creates with default private visibility", async () => {
    const client = buildClient();
    const mockRulesetInstance = {
      get: sinon.spy(() => Promise.resolve(undefined)),
      create: sinon.spy(() => Promise.resolve()),
      update: sinon.spy(() => Promise.resolve()),
    };

    stubRepos(client.rest.repos, "get", () => {
      throw error404;
    });
    stubUsers(
      client.rest.users,
      "getAuthenticated",
      () => Promise.resolve({ data: { login: "testuser" } }),
    );
    const stubCreate = stubRepos(
      client.rest.repos,
      "createForAuthenticatedUser",
      () => Promise.resolve({ data: { name: "myrepo" } }),
    );
    const rulesetStub = stubRuleset(mockRulesetInstance);

    await new RepoSetup(client, "myrepo").create();

    const params = stubCreate.firstCall.args[0] as any;
    expect(params.private).to.equal(true);
    rulesetStub.restore();
  });

  it("creates with explicit public visibility", async () => {
    const client = buildClient();
    const mockRulesetInstance = {
      get: sinon.spy(() => Promise.resolve(undefined)),
      create: sinon.spy(() => Promise.resolve()),
      update: sinon.spy(() => Promise.resolve()),
    };

    stubRepos(client.rest.repos, "get", () => {
      throw error404;
    });
    stubUsers(
      client.rest.users,
      "getAuthenticated",
      () => Promise.resolve({ data: { login: "testuser" } }),
    );
    const stubCreate = stubRepos(
      client.rest.repos,
      "createForAuthenticatedUser",
      () => Promise.resolve({ data: { name: "myrepo" } }),
    );
    const rulesetStub = stubRuleset(mockRulesetInstance);

    await new RepoSetup(client, "myrepo", undefined, false).create();

    const params = stubCreate.firstCall.args[0] as any;
    expect(params.private).to.equal(false);
    rulesetStub.restore();
  });

  it("applies ruleset with correct repo info", async () => {
    const client = buildClient();
    const rulesetCalls: Array<[any, string, string, string]> = [];

    const mockRulesetInstance = {
      get: sinon.spy(() => Promise.resolve(undefined)),
      create: sinon.spy(() => Promise.resolve()),
      update: sinon.spy(() => Promise.resolve()),
    };

    const origRuleset = internals.Ruleset;
    const Mock = function (
      this: any,
      c: any,
      owner: string,
      repo: string,
      name: string,
    ) {
      rulesetCalls.push([c, owner, repo, name]);
      return mockRulesetInstance;
    } as any;
    Mock.prototype = Ruleset.prototype;
    internals.Ruleset = Mock;
    const restoreRuleset = () => {
      internals.Ruleset = origRuleset;
    };

    const stubGet = stubRepos(client.rest.repos, "get", () => {
      throw error404;
    });
    const stubAuth = stubUsers(
      client.rest.users,
      "getAuthenticated",
      () => Promise.resolve({ data: { login: "testuser" } }),
    );
    const stubCreate = stubRepos(
      client.rest.repos,
      "createForAuthenticatedUser",
      () => Promise.resolve({ data: { name: "myrepo" } }),
    );

    await new RepoSetup(client, "myrepo").create();

    expect(rulesetCalls.length).to.equal(1);
    const [callClient, callOwner, callRepo, callName] = rulesetCalls[0]!;
    expect(callClient).to.be.instanceOf(Octokit);
    expect(callOwner).to.equal("testuser");
    expect(callRepo).to.equal("myrepo");
    expect(callName).to.equal("default-branch");

    expect(stubGet.callCount).to.equal(1);
    expect(stubAuth.callCount).to.equal(2);
    expect(stubCreate.callCount).to.equal(1);
    restoreRuleset();
  });

  it("with org owner creates in org", async () => {
    const client = buildClient();
    const mockRulesetInstance = {
      get: sinon.spy(() => Promise.resolve(undefined)),
      create: sinon.spy(() => Promise.resolve()),
      update: sinon.spy(() => Promise.resolve()),
    };

    const stubGet = stubRepos(client.rest.repos, "get", () => {
      throw error404;
    });
    const stubCreateInOrg = stubRepos(
      client.rest.repos,
      "createInOrg",
      () => Promise.resolve({ data: { name: "myrepo" } }),
    );
    const stubCreateForUser = stubRepos(
      client.rest.repos,
      "createForAuthenticatedUser",
      () => Promise.resolve({ data: { name: "myrepo" } }),
    );
    const rulesetStub = stubRuleset(mockRulesetInstance);

    await new RepoSetup(client, "myrepo", "myorg").create();

    expect(stubCreateInOrg.callCount).to.equal(1);
    expect(stubCreateForUser.callCount).to.equal(0);
    const params = stubCreateInOrg.firstCall.args[0] as any;
    expect(params.org).to.equal("myorg");

    expect(stubGet.callCount).to.equal(1);
    rulesetStub.restore();
  });

  it("updates ruleset when it already exists", async () => {
    const client = buildClient();
    let updateCalled = false;
    const mockRulesetInstance = {
      get: sinon.spy(() => Promise.resolve({ id: 42 })),
      create: sinon.spy(() => Promise.resolve()),
      update: sinon.spy(() => {
        updateCalled = true;
        return Promise.resolve();
      }),
    };

    const stubGet = stubRepos(
      client.rest.repos,
      "get",
      () => Promise.resolve({ data: { name: "myrepo" } }),
    );
    const stubUpdateRepo = stubRepos(client.rest.repos, "update", () =>
      Promise.resolve({ data: { name: "myrepo" } }));
    const rulesetStub = stubRuleset(mockRulesetInstance);

    await new RepoSetup(client, "myrepo", "someowner").create();

    expect(updateCalled).to.equal(true);
    expect(stubGet.callCount).to.equal(1);
    expect(stubUpdateRepo.callCount).to.equal(1);
    rulesetStub.restore();
  });

  it("calls process.exit on repo creation error", async () => {
    const client = buildClient();
    const mockRulesetInstance = {
      get: sinon.spy(() => Promise.resolve(undefined)),
      create: sinon.spy(() => Promise.resolve()),
      update: sinon.spy(() => Promise.resolve()),
    };

    const stubGet = stubRepos(client.rest.repos, "get", () => {
      throw error404;
    });
    const stubAuth = stubUsers(client.rest.users, "getAuthenticated", () => {
      throw new Error("auth failed");
    });
    const rulesetStub = stubRuleset(mockRulesetInstance);

    await expect(new RepoSetup(client, "myrepo").create()).to.be.rejectedWith(
      /process\.exit/,
    );

    expect(stubAuth.callCount).to.equal(1);
    expect(stubGet.callCount).to.equal(0);
    rulesetStub.restore();
  });

  it("calls process.exit on ruleset error", async () => {
    const client = buildClient();
    const mockRulesetInstance = {
      get: sinon.spy(() => Promise.reject(new Error("ruleset error"))),
      create: sinon.spy(() => Promise.resolve()),
      update: sinon.spy(() => Promise.resolve()),
    };

    const stubGet = stubRepos(
      client.rest.repos,
      "get",
      () => Promise.resolve({ data: { name: "myrepo" } }),
    );
    const rulesetStub = stubRuleset(mockRulesetInstance);

    await expect(
      new RepoSetup(client, "myrepo", "owner").create(),
    ).to.be.rejectedWith(/process\.exit/);

    expect(stubGet.callCount).to.equal(1);
    rulesetStub.restore();
  });

  it("re-throws non-404 error from repos.get()", async () => {
    const client = buildClient();

    const stubGet = stubRepos(client.rest.repos, "get", () => {
      throw error500;
    });

    await expect(
      new RepoSetup(client, "myrepo", "owner").create(),
    ).to.be.rejectedWith(/process\.exit/);

    expect(stubGet.callCount).to.equal(1);
  });
});
