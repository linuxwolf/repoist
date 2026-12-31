import { afterEach, describe, it } from "bun:test";
import { Octokit } from "octokit";
import { expect } from "chai";
import sinon from "sinon";
import { Ruleset } from "./ruleset.ts";

/* eslint-disable @typescript-eslint/no-explicit-any */

function stubRepos(repoObj: any, methodName: string, impl: any) {
  return sinon.stub(repoObj, methodName).callsFake(() => impl());
}

function buildClient() {
  return new Octokit();
}

// -- Constructor --

describe("Ruleset.constructor tests", () => {
  const client = buildClient();

  it("sets owner, repo, and name", () => {
    const rs = new Ruleset(client, "myowner", "myrepo", "myruleset");
    expect(rs.owner).to.equal("myowner");
    expect(rs.repo).to.equal("myrepo");
    expect(rs.name).to.equal("myruleset");
  });
});

describe("Ruleset.id tests", () => {
  const client = buildClient();
  const rs = new Ruleset(client, "o", "r", "n");

  it("is undefined before get()", () => {
    expect(rs.id).to.be.undefined;
  });
});

// -- get() --

describe("Ruleset.get() tests", () => {
  const client = buildClient();

  afterEach(() => {
    sinon.restore();
  });

  it("returns matching ruleset and sets id", async () => {
    const rulesetStub = stubRepos(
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

    expect(result).to.be.an("object").that.is.not.undefined;
    expect(result!.id).to.equal(99);
    expect(result!.name).to.equal("myruleset");
    expect(rs.id).to.equal(99);

    expect(rulesetStub.callCount).to.equal(1);
  });

  it("returns undefined when no match", async () => {
    const rulesetStub = stubRepos(
      client.rest.repos,
      "getRepoRulesets",
      () => Promise.resolve({ data: [{ id: 42, name: "other" }] }),
    );

    const rs = new Ruleset(client, "owner", "repo", "myruleset");
    const result = await rs.get();

    expect(result).to.be.undefined;
    expect(rs.id).to.be.undefined;

    expect(rulesetStub.callCount).to.equal(1);
  });

  it("calls API with owner and repo", async () => {
    const getSpy = stubRepos(
      client.rest.repos,
      "getRepoRulesets",
      () => Promise.resolve({ data: [] }),
    );

    const rs = new Ruleset(client, "testowner", "testrepo", "myruleset");
    await rs.get();

    expect(getSpy.callCount).to.equal(1);
    expect(getSpy.firstCall.args[0]).to.deep.equal({
      owner: "testowner",
      repo: "testrepo",
    });
  });
});

// -- create() --

describe("Ruleset.create() tests", () => {
  const client = buildClient();

  afterEach(() => {
    sinon.restore();
  });

  it("calls API with owner, repo, name and all default params", async () => {
    const createSpy = stubRepos(
      client.rest.repos,
      "createRepoRuleset",
      () => Promise.resolve({}),
    );

    await new Ruleset(client, "owner", "repo", "myruleset").create();

    expect(createSpy.callCount).to.equal(1);
    const params = createSpy.firstCall.args[0];

    // Base params
    expect(params.owner).to.equal("owner");
    expect(params.repo).to.equal("repo");
    expect(params.name).to.equal("myruleset");
    expect(params.target).to.equal("branch");
    expect(params.enforcement).to.equal("active");

    // Conditions
    expect(params.conditions).to.deep.equal({
      ref_name: {
        include: ["~DEFAULT_BRANCH"],
        exclude: [],
      },
    });

    // Rules presence
    const ruleTypes = params.rules.map((r: { type: string }) => r.type);
    expect(ruleTypes).to.include("deletion");
    expect(ruleTypes).to.include("required_linear_history");
    expect(ruleTypes).to.include("required_signatures");
    expect(ruleTypes).to.include("non_fast_forward");
    expect(ruleTypes).to.include("pull_request");
    expect(ruleTypes).to.include("required_status_checks");

    // Detailed rule parameters
    const pr = params.rules.find((r: { type: string }) =>
      r.type === "pull_request"
    );
    expect(pr.parameters).to.deep.equal({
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
    expect(sc.parameters).to.deep.equal({
      do_not_enforce_on_create: true,
      required_status_checks: [
        { context: "tests", integration_id: 15368 },
        { context: "coding-checks", integration_id: 15368 },
        { context: "lint-pr-title", integration_id: 15368 },
      ],
      strict_required_status_checks_policy: false,
    });
  });
});

// -- update() --

describe("Ruleset.update() tests", () => {
  const client = buildClient();

  afterEach(() => {
    sinon.restore();
  });

  it("calls API with all required params including ruleset_id", async () => {
    const getStub = stubRepos(
      client.rest.repos,
      "getRepoRulesets",
      () => Promise.resolve({ data: [{ id: 77, name: "myruleset" }] }),
    );

    const updateSpy = stubRepos(
      client.rest.repos,
      "updateRepoRuleset",
      () => Promise.resolve({}),
    );

    const rs = new Ruleset(client, "owner", "repo", "myruleset");

    await rs.get();
    expect(rs.id).to.equal(77);
    expect(getStub.callCount).to.equal(1);

    await rs.update();

    expect(updateSpy.callCount).to.equal(1);
    const params = updateSpy.firstCall.args[0];

    expect(params.owner).to.equal("owner");
    expect(params.repo).to.equal("repo");
    expect(params.name).to.equal("myruleset");
    expect(params.ruleset_id).to.equal(77);
    expect(params.target).to.equal("branch");
    expect(params.enforcement).to.equal("active");
    expect(params.conditions).to.deep.equal({
      ref_name: {
        include: ["~DEFAULT_BRANCH"],
        exclude: [],
      },
    });
  });
});