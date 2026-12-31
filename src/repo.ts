import { Octokit, RequestError } from "octokit";
import { Ruleset } from "./ruleset.ts";
import type { Endpoints } from "@octokit/types";

type UserRepoCreateParameters = Endpoints["POST /user/repos"]["parameters"];
type OrgRepoCreateParameters =
  Endpoints["POST /orgs/{org}/repos"]["parameters"];

interface RepoName {
  readonly owner: string;
  readonly name: string;
}

export class RepoSetup {
  #client: Octokit;
  owner?: string;
  repo: string;

  constructor(client: Octokit, repo: string, owner?: string) {
    this.#client = client;
    this.owner = owner;
    this.repo = repo;
  }

  async create() {
    let repo: RepoName;

    try {
      let path = await this.#getRepo();
      if (!path) {
        path = await this.#createRepo();
        console.log(`created repo ${path}`);
      }
      repo = path;
    } catch (err) {
      console.error(`could not create repo: ${(err as Error).message}`);
      Deno.exit(1);
    }
    console.log(`repo is "${repo.owner}/${repo.name}"`);

    try {
      const setup = new internals.Ruleset(
        this.#client,
        repo.owner,
        repo.name,
        "default-branch",
      );
      if (await setup.get() === undefined) {
        await setup.create();
      } else {
        await setup.update();
      }
      console.log('applied "default-branch" ruleset');
    } catch (err) {
      console.error(
        `could not apply "default-branch" ruleset: ${(err as Error).message}`,
      );
      Deno.exit(1);
    }
  }

  async #getRepo() {
    const owner = this.owner ??
      (await this.#client.rest.users.getAuthenticated()).data.login;
    const repo = this.repo;

    try {
      const {
        data,
      } = await this.#client.rest.repos.get({
        owner,
        repo: repo,
      });
      return {
        owner,
        name: data.name,
      };
    } catch (err) {
      if (err instanceof RequestError && err.status == 404) {
        return undefined;
      }
      throw err;
    }
  }

  async #createRepo() {
    const base = {
      name: this.repo,
      default_branch: "main",
      private: true,
      has_issues: true,
      has_projects: true,
      has_wiki: false,
      allow_merge_commit: false,
      allow_rebase_merge: false,
      allow_squash_merge: true,
      delete_branch_on_merge: true,
      squash_merge_commit_title: "PR_TITLE",
      squash_merge_commit_message: "PR_BODY",
    };

    if (!this.owner) {
      const params = {
        ...base,
        has_discussions: false,
      } as UserRepoCreateParameters;
      const {
        data: repo,
      } = await this.#client.rest.repos.createForAuthenticatedUser(params);

      const {
        data: { login },
      } = await this.#client.rest.users.getAuthenticated();

      return {
        owner: login,
        name: repo.name,
      };
    } else {
      const org = this.owner;
      const params = {
        ...base,
        org,
      } as OrgRepoCreateParameters;
      const {
        data: repo,
      } = await this.#client.rest.repos.createInOrg(params);

      return {
        owner: org,
        name: repo.name,
      };
    }
  }

  static open(repo: string, owner?: string, auth?: string) {
    if (!auth) {
      auth = Deno.env.get("REPOIST_GITHUB_TOKEN") ||
        Deno.env.get("GITHUB_TOKEN")!;
    }
    const client = new internals.Octokit({ auth });

    return new internals.RepoSetup(client, repo, owner);
  }
}

interface InternalExports {
  Octokit: typeof Octokit;
  Ruleset: typeof Ruleset;
  RepoSetup: typeof RepoSetup;
}

export const internals: InternalExports = {
  Octokit,
  Ruleset,
  RepoSetup,
};
