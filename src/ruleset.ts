import type { Octokit } from "octokit";
import type { Endpoints } from "@octokit/types";

type RulesetCreateParameters =
  Endpoints["POST /repos/{owner}/{repo}/rulesets"]["parameters"];
type RulesetUpdateParameters =
  Endpoints["PUT /repos/{owner}/{repo}/rulesets/{ruleset_id}"]["parameters"];

const RULESET_PARAMS = {
  target: "branch",
  enforcement: "active",
  conditions: {
    ref_name: {
      include: ["~DEFAULT_BRANCH"],
      exclude: [],
    },
  },
  rules: [
    { type: "deletion" },
    { type: "required_linear_history" },
    { type: "required_signatures" },
    { type: "non_fast_forward" },
    {
      type: "pull_request",
      parameters: {
        allowed_merge_methods: ["squash"],
        dismiss_stale_reviews_on_push: false,
        require_code_owner_review: false,
        require_last_push_approval: false,
        required_approving_review_count: 0,
        required_review_thread_resolution: false,
      },
    },
    {
      type: "required_status_checks",
      parameters: {
        do_not_enforce_on_create: true,
        required_status_checks: [
          { context: "tests", integration_id: 15368 },
          { context: "coding-checks", integration_id: 15368 },
          { context: "lint-pr-title", integration_id: 15368 },
        ],
        strict_required_status_checks_policy: false,
      },
    },
  ],
};

export class Ruleset {
  #client: Octokit;
  readonly owner: string;
  readonly repo: string;
  readonly name: string;

  #id?: number;

  constructor(client: Octokit, owner: string, repo: string, name: string) {
    this.#client = client;
    this.owner = owner;
    this.repo = repo;
    this.name = name;
  }

  get id() {
    return this.#id;
  }

  async get() {
    const { owner, repo, name } = this;
    const { data: all } = await this.#client.rest.repos.getRepoRulesets({
      owner,
      repo,
    });
    const ruleset = all.find((r) => (r.name === name));
    if (ruleset !== undefined) {
      this.#id = ruleset.id;
    }

    return ruleset;
  }
  async create() {
    const { owner, repo, name } = this;
    const params = {
      ...RULESET_PARAMS,
      owner,
      repo,
      name,
    } as RulesetCreateParameters;
    await this.#client.rest.repos.createRepoRuleset(params);
  }
  async update() {
    const { owner, repo, name } = this;
    const ruleset_id = this.id!;
    const params = {
      ...RULESET_PARAMS,
      owner,
      repo,
      ruleset_id,
      name,
    } as RulesetUpdateParameters;
    await this.#client.rest.repos.updateRepoRuleset(params);
  }
}
