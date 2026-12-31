// deno-lint-ignore-file no-explicit-any
import { Octokit, RequestError } from "octokit";
import { spy, stub } from "@std/testing/mock";
import { expect } from "@std/expect";
import { internals, RepoSetup } from "./repo.ts";
import { Ruleset } from "./ruleset.ts";

function stubRepos(obj: any, methodName: string, impl: () => any) {
  return stub(obj, methodName, spy(() => impl()) as any);
}

function stubUsers(obj: any, methodName: string, impl: () => any) {
  return stub(obj, methodName, spy(() => impl()) as any);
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

stub(Deno, "exit", (code?: number) => {
  throw new Error(`Deno.exit(${code})`) as never;
});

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
    [Symbol.dispose]: () => {
      internals.Ruleset = orig;
    },
  };
}

// -- Constructor --

Deno.test("RepoSetup.constructor tests", async (t) => {
  const client = buildClient();

  await t.step("sets repo and owner", () => {
    const rs = new RepoSetup(client, "myrepo", "myowner");
    expect(rs.repo).toBe("myrepo");
    expect(rs.owner).toBe("myowner");
  });

  await t.step("owner is optional", () => {
    const rs = new RepoSetup(client, "myrepo");
    expect(rs.repo).toBe("myrepo");
    expect(rs.owner).toBeUndefined();
  });
});

// -- open() --

Deno.test("RepoSetup.open() tests", async (t) => {
  await t.step("returns RepoSetup instance", () => {
    const rs = RepoSetup.open("myrepo", "myowner", "test-token");
    expect(rs).toBeInstanceOf(RepoSetup);
    expect(rs.owner).toBe("myowner");
    expect(rs.repo).toBe("myrepo");
  });

  await t.step("without owner", () => {
    const rs = RepoSetup.open("myrepo", undefined, "test-token");
    expect(rs).toBeInstanceOf(RepoSetup);
    expect(rs.owner).toBeUndefined();
    expect(rs.repo).toBe("myrepo");
  });

  await t.step("uses env var REPOIST_GITHUB_TOKEN when auth is missing", () => {
    using stubEnv = stub(
      Deno.env,
      "get",
      (key: string) =>
        key === "REPOIST_GITHUB_TOKEN" ? "env-provided-token" : undefined,
    );
    const rs = RepoSetup.open("myrepo");
    expect(rs).toBeInstanceOf(RepoSetup);
    expect(rs.repo).toBe("myrepo");
    expect(rs.owner).toBeUndefined();

    // Verification of stub call count
    expect(stubEnv.calls.length).toBe(1);
    expect(stubEnv.calls[0].args).toEqual(["REPOIST_GITHUB_TOKEN"]);
  });

  await t.step(
    "uses fallback env var GITHUB_TOKEN when auth is missing",
    () => {
      using stubEnv = stub(
        Deno.env,
        "get",
        (key: string) => key === "GITHUB_TOKEN" ? "fallback-token" : undefined,
      );
      const rs = RepoSetup.open("myrepo");
      expect(rs).toBeInstanceOf(RepoSetup);
      expect(rs.owner).toBeUndefined();

      // Verification of stub call count
      expect(stubEnv.calls.length).toBe(2);
      expect(stubEnv.calls[0].args).toEqual(["REPOIST_GITHUB_TOKEN"]);
      expect(stubEnv.calls[1].args).toEqual(["GITHUB_TOKEN"]);
    },
  );
});

// -- create() --

Deno.test("RepoSetup.create() tests", {
  sanitizeOps: false,
  sanitizeResources: false,
}, async (t) => {
  await t.step("creates user repo when it does not exist", async () => {
    const client = buildClient();
    const mockRulesetInstance = {
      get: spy(() => Promise.resolve(undefined)),
      create: spy(() => Promise.resolve()),
      update: spy(() => Promise.resolve()),
    };

    using stubGet = stubRepos(client.rest.repos, "get", () => {
      throw error404;
    });
    using stubAuth = stubUsers(
      client.rest.users,
      "getAuthenticated",
      () => Promise.resolve({ data: { login: "testuser" } }),
    );
    using stubCreate = stubRepos(
      client.rest.repos,
      "createForAuthenticatedUser",
      () => Promise.resolve({ data: { name: "myrepo" } }),
    );
    using _ = stubRuleset(mockRulesetInstance);

    await new RepoSetup(client, "myrepo").create();

    expect(stubCreate.calls.length).toBe(1);
    const params = stubCreate.calls[0].args[0] as any;
    expect(params.name).toBe("myrepo");
    expect(params.private).toBe(true);

    // Verification of stub call counts
    expect(stubGet.calls.length).toBe(1);
    expect(stubAuth.calls.length).toBe(2);
  });

  await t.step("skips repo creation when repo exists", async () => {
    const client = buildClient();
    const mockRulesetInstance = {
      get: spy(() => Promise.resolve(undefined)),
      create: spy(() => Promise.resolve()),
      update: spy(() => Promise.resolve()),
    };

    using stubGet = stubRepos(
      client.rest.repos,
      "get",
      () => Promise.resolve({ data: { name: "myrepo" } }),
    );
    using stubCreate = stubRepos(
      client.rest.repos,
      "createForAuthenticatedUser",
      () => Promise.resolve({ data: { name: "myrepo" } }),
    );
    using _ = stubRuleset(mockRulesetInstance);

    await new RepoSetup(client, "myrepo", "someowner").create();

    expect(stubGet.calls.length).toBe(1);
    expect(stubCreate.calls.length).toBe(0);
  });

  await t.step("applies ruleset with correct repo info", async () => {
    const client = buildClient();
    const rulesetCalls: Array<[any, string, string, string]> = [];

    const mockRulesetInstance = {
      get: spy(() => Promise.resolve(undefined)),
      create: spy(() => Promise.resolve()),
      update: spy(() => Promise.resolve()),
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
    using _rulesetStub = {
      [Symbol.dispose]: () => {
        internals.Ruleset = origRuleset;
      },
    };

    using stubGet = stubRepos(client.rest.repos, "get", () => {
      throw error404;
    });
    using stubAuth = stubUsers(
      client.rest.users,
      "getAuthenticated",
      () => Promise.resolve({ data: { login: "testuser" } }),
    );
    using stubCreate = stubRepos(
      client.rest.repos,
      "createForAuthenticatedUser",
      () => Promise.resolve({ data: { name: "myrepo" } }),
    );

    await new RepoSetup(client, "myrepo").create();

    expect(rulesetCalls.length).toBe(1);
    expect(rulesetCalls[0][1]).toBe("testuser");
    expect(rulesetCalls[0][2]).toBe("myrepo");
    expect(rulesetCalls[0][3]).toBe("default-branch");

    // Verification of stub call counts
    expect(stubGet.calls.length).toBe(1);
    expect(stubAuth.calls.length).toBe(2);
    expect(stubCreate.calls.length).toBe(1);
  });

  await t.step("with org owner creates in org", async () => {
    const client = buildClient();
    const mockRulesetInstance = {
      get: spy(() => Promise.resolve(undefined)),
      create: spy(() => Promise.resolve()),
      update: spy(() => Promise.resolve()),
    };

    using stubGet = stubRepos(client.rest.repos, "get", () => {
      throw error404;
    });
    using stubCreateInOrg = stubRepos(
      client.rest.repos,
      "createInOrg",
      () => Promise.resolve({ data: { name: "myrepo" } }),
    );
    using stubCreateForUser = stubRepos(
      client.rest.repos,
      "createForAuthenticatedUser",
      () => Promise.resolve({ data: { name: "myrepo" } }),
    );
    using _ = stubRuleset(mockRulesetInstance);

    await new RepoSetup(client, "myrepo", "myorg").create();

    expect(stubCreateInOrg.calls.length).toBe(1);
    expect(stubCreateForUser.calls.length).toBe(0);
    const params = stubCreateInOrg.calls[0].args[0] as any;
    expect(params.org).toBe("myorg");

    // Verification of stub call counts
    expect(stubGet.calls.length).toBe(1);
  });

  await t.step("updates ruleset when it already exists", async () => {
    const client = buildClient();
    let updateCalled = false;
    const mockRulesetInstance = {
      get: spy(() => Promise.resolve({ id: 42 })),
      create: spy(() => Promise.resolve()),
      update: spy(() => {
        updateCalled = true;
        return Promise.resolve();
      }),
    };

    using stubGet = stubRepos(
      client.rest.repos,
      "get",
      () => Promise.resolve({ data: { name: "myrepo" } }),
    );
    using _ = stubRuleset(mockRulesetInstance);

    await new RepoSetup(client, "myrepo", "someowner").create();

    expect(updateCalled).toBe(true);
    // Verification of stub call counts
    expect(stubGet.calls.length).toBe(1);
  });

  await t.step("calls Deno.exit on repo creation error", async () => {
    const client = buildClient();
    const mockRulesetInstance = {
      get: spy(() => Promise.resolve(undefined)),
      create: spy(() => Promise.resolve()),
      update: spy(() => Promise.resolve()),
    };

    using stubGet = stubRepos(client.rest.repos, "get", () => {
      throw error404;
    });
    using stubAuth = stubUsers(client.rest.users, "getAuthenticated", () => {
      throw new Error("auth failed");
    });
    using _ = stubRuleset(mockRulesetInstance);

    await expect(new RepoSetup(client, "myrepo").create()).rejects.toThrow(
      /Deno\.exit/,
    );

    // Verification of stub call counts
    expect(stubAuth.calls.length).toBe(1);
    expect(stubGet.calls.length).toBe(0);
  });

  await t.step("calls Deno.exit on ruleset error", async () => {
    const client = buildClient();
    const mockRulesetInstance = {
      get: spy(() => Promise.reject(new Error("ruleset error"))),
      create: spy(() => Promise.resolve()),
      update: spy(() => Promise.resolve()),
    };

    using stubGet = stubRepos(
      client.rest.repos,
      "get",
      () => Promise.resolve({ data: { name: "myrepo" } }),
    );
    using _ = stubRuleset(mockRulesetInstance);

    await expect(new RepoSetup(client, "myrepo", "owner").create()).rejects
      .toThrow(/Deno\.exit/);

    // Verification of stub call counts
    expect(stubGet.calls.length).toBe(1);
  });

  await t.step("re-throws non-404 error from repos.get()", async () => {
    const client = buildClient();

    using stubGet = stubRepos(client.rest.repos, "get", () => {
      throw error500;
    });

    await expect(new RepoSetup(client, "myrepo", "owner").create()).rejects
      .toThrow(/Deno\.exit/);

    // Verification of stub call counts
    expect(stubGet.calls.length).toBe(1);
  });
});
