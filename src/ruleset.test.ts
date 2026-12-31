// deno-lint-ignore-file no-explicit-any
import { Octokit } from "octokit";
import { Ruleset } from "./ruleset.ts";
import { stub } from "@std/testing/mock";
import { expect } from "@std/expect";

function stubRepos(repoObj: any, methodName: string, impl: any) {
  return stub(repoObj, methodName, impl as any) as any;
}

function buildClient() {
  return new Octokit();
}

// -- Constructor --

Deno.test("Ruleset.constructor tests", async (t) => {
  const client = buildClient();

  await t.step("sets owner, repo, and name", () => {
    const rs = new Ruleset(client, "myowner", "myrepo", "myruleset");
    expect(rs.owner).toBe("myowner");
    expect(rs.repo).toBe("myrepo");
    expect(rs.name).toBe("myruleset");
  });
});

Deno.test("Ruleset.id tests", async (t) => {
  const client = buildClient();
  const rs = new Ruleset(client, "o", "r", "n");

  await t.step("is undefined before get()", () => {
    expect(rs.id).toBeUndefined();
  });
});

// -- get() --

Deno.test("Ruleset.get() tests", async (t) => {
  const client = buildClient();

  await t.step("returns matching ruleset and sets id", async () => {
    using rulesetStub = stubRepos(
      client.rest.repos,
      "getRepoRulesets",
      () =>
        Promise.resolve({
          data: [
            { id: 42, name: "other" },
            { id: 99, name: "myruleset" },
          ],
        }),
    );

    const rs = new Ruleset(client, "owner", "repo", "myruleset");
    const result = await rs.get();

    expect(result).toBeDefined();
    expect(result!.id).toBe(99);
    expect(result!.name).toBe("myruleset");
    expect(rs.id).toBe(99);

    // Verification of stub call count
    expect(rulesetStub.calls.length).toBe(1);
  });

  await t.step("returns undefined when no match", async () => {
    using rulesetStub = stubRepos(
      client.rest.repos,
      "getRepoRulesets",
      () => Promise.resolve({ data: [{ id: 42, name: "other" }] }),
    );

    const rs = new Ruleset(client, "owner", "repo", "myruleset");
    const result = await rs.get();

    expect(result).toBeUndefined();
    expect(rs.id).toBeUndefined();

    // Verification of stub call count
    expect(rulesetStub.calls.length).toBe(1);
  });

  await t.step("calls API with owner and repo", async () => {
    using getSpy = stubRepos(
      client.rest.repos,
      "getRepoRulesets",
      () => Promise.resolve({ data: [] }),
    );

    const rs = new Ruleset(client, "testowner", "testrepo", "myruleset");
    await rs.get();

    expect(getSpy.calls.length).toBe(1);
    expect(getSpy.calls[0].args[0]).toEqual({
      owner: "testowner",
      repo: "testrepo",
    });
  });
});

// -- create() --

Deno.test("Ruleset.create() tests", async (t) => {
  const client = buildClient();

  await t.step(
    "calls API with owner, repo, name and all default params",
    async () => {
      using createSpy = stubRepos(
        client.rest.repos,
        "createRepoRuleset",
        () => Promise.resolve({}),
      );

      await new Ruleset(client, "owner", "repo", "myruleset").create();

      expect(createSpy.calls.length).toBe(1);
      const params = createSpy.calls[0].args[0];

      // Base params
      expect(params.owner).toBe("owner");
      expect(params.repo).toBe("repo");
      expect(params.name).toBe("myruleset");
      expect(params.target).toBe("branch");
      expect(params.enforcement).toBe("active");

      // Conditions
      expect(params.conditions).toEqual({
        ref_name: {
          include: ["~DEFAULT_BRANCH"],
          exclude: [],
        },
      });

      // Rules presence
      const ruleTypes = params.rules.map((r: { type: string }) => r.type);
      expect(ruleTypes).toContain("deletion");
      expect(ruleTypes).toContain("required_linear_history");
      expect(ruleTypes).toContain("required_signatures");
      expect(ruleTypes).toContain("non_fast_forward");
      expect(ruleTypes).toContain("pull_request");
      expect(ruleTypes).toContain("required_status_checks");

      // Detailed rule parameters
      const pr = params.rules.find((r: { type: string }) =>
        r.type === "pull_request"
      );
      expect(pr.parameters).toEqual({
        allowed_merge_methods: ["squash"],
        dismiss_stale_reviews_on_push: false,
        require_code_owner_review: false,
        require_last_push_approval: false,
        required_approving_review_count: 0,
        required_review_thread_resolution: false,
      });

      const sc = params.rules.find((r: { type: string }) =>
        r.type === "required_status_checks"
      );
      expect(sc.parameters).toEqual({
        do_not_enforce_on_create: true,
        required_status_checks: [
          { context: "tests", integration_id: 15368 },
          { context: "coding-checks", integration_id: 15368 },
          { context: "lint-pr-title", integration_id: 15368 },
        ],
        strict_required_status_checks_policy: false,
      });
    },
  );
});

// -- update() --

Deno.test("Ruleset.update() tests", async (t) => {
  const client = buildClient();

  await t.step(
    "calls API with all required params including ruleset_id",
    async () => {
      using getStub = stubRepos(
        client.rest.repos,
        "getRepoRulesets",
        () => Promise.resolve({ data: [{ id: 77, name: "myruleset" }] }),
      );

      using updateSpy = stubRepos(
        client.rest.repos,
        "updateRepoRuleset",
        () => Promise.resolve({}),
      );

      const rs = new Ruleset(client, "owner", "repo", "myruleset");

      await rs.get();
      expect(rs.id).toBe(77);
      expect(getStub.calls.length).toBe(1);

      await rs.update();

      expect(updateSpy.calls.length).toBe(1);
      const params = updateSpy.calls[0].args[0];

      expect(params.owner).toBe("owner");
      expect(params.repo).toBe("repo");
      expect(params.name).toBe("myruleset");
      expect(params.ruleset_id).toBe(77);
      expect(params.target).toBe("branch");
      expect(params.enforcement).toBe("active");
      expect(params.conditions).toEqual({
        ref_name: {
          include: ["~DEFAULT_BRANCH"],
          exclude: [],
        },
      });
    },
  );
});
