import { Octokit, RequestError } from "octokit";
import { Ruleset } from "./ruleset.ts";
import type { Endpoints } from "@octokit/types";

type UserRepoCreateParameters = Endpoints["POST /user/repos"]["parameters"];
type OrgRepoCreateParameters =
  Endpoints["POST /orgs/{org}/repos"]["parameters"];
type RepoUpdateParameters = Endpoints["PATCH /repos/{owner}/{repo}"]["parameters"];

// Asks the GitHub CLI (expected in PATH) for a token; undefined when it has no login.
function ghAuthToken(): string | undefined {
  const proc = Bun.spawnSync(["gh", "auth", "token"], {
    stdout: "pipe",
    stderr: "ignore",
  });
  if (proc.exitCode !== 0) return undefined;
  const token = new TextDecoder().decode(proc.stdout).trim();
  return token || undefined;
}

// Standard repo settings. `private` applies to creation only; an update never
// changes a repo's visibility, so it is stripped from update parameters.
const REPO_SETTINGS = {
  default_branch: "main",
  private: true,
  has_issues: true,
  has_projects: true,
  has_wiki: false,
  allow_merge_commit: false,
  allow_rebase_merge: false,
  allow_squash_merge: true,
  allow_auto_merge: true,
  delete_branch_on_merge: true,
  squash_merge_commit_title: "PR_TITLE",
  squash_merge_commit_message: "PR_BODY",
};

interface RepoName {
  readonly owner: string;
  readonly name: string;
}

export class RepoSetup {
  #client: Octokit;
  owner?: string;
  repo: string;
  #visibility?: boolean;

  constructor(client: Octokit, repo: string, owner?: string, visibility?: boolean) {
    this.#client = client;
    this.owner = owner;
    this.repo = repo;
    this.#visibility = visibility;
  }

  async create() {
    let repo: RepoName;

    try {
      let path = await this.#getRepo();
      if (!path) {
        path = await this.#createRepo();
        console.log(`created repo ${path}`);
      } else {
        await this.#updateRepo(path);
        console.log(`updated repo ${path}`);
      }
      repo = path;
    } catch (err) {
      console.error(`could not create repo: ${(err as Error).message}`);
      process.exit(1);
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
      process.exit(1);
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
      ...REPO_SETTINGS,
      private: this.#visibility ?? REPO_SETTINGS.private,
      name: this.repo,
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

  async #updateRepo(repo: RepoName) {
    const { private: _private, ...settings } = REPO_SETTINGS;
    const params = {
      ...settings,
      // Visibility changes only when explicitly requested.
      ...(this.#visibility !== undefined ? { private: this.#visibility } : {}),
      owner: repo.owner,
      repo: repo.name,
    } as RepoUpdateParameters;
    await this.#client.rest.repos.update(params);
  }

  static open(repo: string, owner?: string, auth?: string, visibility?: boolean) {
    if (!auth) {
      auth = process.env.REPOIST_GITHUB_TOKEN ||
        process.env.GITHUB_TOKEN || ghAuthToken();
    }
    if (!auth) {
      throw new Error(
        "no GitHub token: set REPOIST_GITHUB_TOKEN or GITHUB_TOKEN, or log in with the GitHub CLI",
      );
    }
    const client = new internals.Octokit({ auth });

    return new internals.RepoSetup(client, repo, owner, visibility);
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
