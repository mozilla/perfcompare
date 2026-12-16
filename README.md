# PerfCompare

[![CircleCI](https://circleci.com/gh/mozilla/perfcompare/tree/main.svg?style=shield)](https://circleci.com/gh/mozilla/perfcompare/tree/main)
[![codecov](https://codecov.io/gh/mozilla/perfcompare/branch/main/graph/badge.svg?token=XHP440JFDQ)](https://codecov.io/gh/mozilla/perfcompare)
![GitHub issues](https://img.shields.io/github/issues/mozilla/perfcompare)
![GitHub pull requests](https://img.shields.io/github/issues-pr/mozilla/perfcompare)

Performance Comparison Tool

![screenshot](screenshot.png)

## Documentation

Documentation for how to use PerfCompare can be found in the [Firefox Source Docs under Performance Testing at PerfCompare](https://firefox-source-docs.mozilla.org/testing/perfdocs/perfcompare.html).

## Command-line comparisons

### CLI usage

Use Node 22 or newer. Once installed, run `perfcompare-cli --help` for options or `perfcompare-cli --version` to check the installed version.

```sh
perfcompare-cli "https://perf.compare/compare-lando-results?landoInstance=lando-prod-2025&baseLando=132997&newLando=132998&baseRepo=try&newRepo=try&framework=13"
perfcompare-cli --rev1 BASE_HASH --rev2 HEAD_HASH
perfcompare-cli compare BASE_HASH HEAD_HASH --framework browsertime --all
perfcompare-cli compare BASE_HASH HEAD_HASH --suite sp3 --changes-only --subtest-counts
perfcompare-cli compare BASE_HASH HEAD_HASH --suite sp3 --spread --sensitivity
perfcompare-cli compare BASE_HASH HEAD_HASH --suite sp3 --job-check --link
perfcompare-cli compare BASE_HASH HEAD_HASH --suite sp3 --matrix
perfcompare-cli compare BASE_HASH HEAD_HASH --suite sp3 --matrix --all --limit 10
perfcompare-cli compare BASE_HASH HEAD_HASH --suite sp3 --subtest chartjs --job-check
perfcompare-cli "$URL" --suite sp3 --subtest TodoMVC-React-Complex-DOM/total --exact
perfcompare-cli compare BASE_HASH HEAD_HASH --signature SIGNATURE_ID --details --modes
perfcompare-cli compare BASE_HASH HEAD_HASH --signature SIGNATURE_ID --raw --json
perfcompare-cli compare BASE_HASH HEAD_HASH --suite sp3 --use-test student-t
perfcompare-cli --list-tests
```

By default, suite, platform and subtest filters match substrings. `--exact` applies to all three, ignoring case. Use the complete subtest name including any `/total` suffix and the full Treeherder platform name from JSON. The `sp3` alias still works. The website's free-text search remains a substring search.

In PowerShell, pipe a URL through stdin to keep query parameters intact. The npm-generated `.cmd` launcher also works when PowerShell blocks script execution.

```powershell
$URL = 'https://perf.compare/compare-lando-results?landoInstance=lando-prod-2025&baseLando=132997&newLando=132998&baseRepo=try&newRepo=try&framework=13'
$URL | perfcompare-cli.cmd - --suite sp3 --matrix
Get-Clipboard | perfcompare-cli.cmd - --all
```

### Reusing a comparison

Pass the same URL or revisions for each query. The CLI caches successful Lando resolutions for 24 hours, revision prefixes for 10 minutes, and comparison and subtest responses for 2 minutes. Each response expires independently. Output filters and diagnostics reuse the same data.

```sh
perfcompare-cli "$URL"
perfcompare-cli "$URL" --suite sp3 --matrix
perfcompare-cli "$URL" --suite sp3 --subtest chartjs --sensitivity
perfcompare-cli "$URL" --refresh
perfcompare-cli "$URL" --no-cache
```

Use `--refresh` to refetch and replace the entries requested by that command, for example after retriggering jobs. Use `--no-cache` to bypass disk reads and writes. Cache files include raw results. Set `PERFCOMPARE_CLI_CACHE_DIR` to choose a private cache directory. The default is `perfcompare-cli` under `XDG_CACHE_HOME`, Windows `LOCALAPPDATA`, or `~/.cache`.

### Comparison options

Paste a revision comparison, Lando comparison, or subtest comparison URL. The CLI resolves Lando job IDs and uses the link's repositories, frameworks, test, search, and supported sort. The CLI shares the website's platform, status, magnitude, significance and confidence filters. It applies filters for visible columns in the linked table, including advanced columns. A filtered URL shows all matching rows by default. When drilling down from a suite link, column filters select parents. A direct subtest link filters the children. Unsupported filters and sorts produce notes. Browser cookies are not read. With bare revisions, both repositories default to `try` and the CLI queries all frameworks. Full hashes and unambiguous prefixes are accepted. Repeat `--framework` to select specific frameworks, use `--platform` and `--suite` for case-insensitive name matching, and use `--limit` to bound the output after filtering and sorting.

The CLI prints the statistical test and where it came from (`testSource` in JSON). An explicit `--use-test` overrides the URL's `test_version`, followed by the website's `DEFAULT_TEST_VERSION` in `src/common/constants.ts`. No signature-specific recommendation is inferred. Use `--link` for a clickable comparison in Markdown. JSON always includes `url`.

The overview shows flagged improvements and regressions with counts for the remaining matches and hidden profiling rows. Use `--all` for the full table or `--show-profiling` to include profiled jobs. Focused queries show all matching rows by default and accept `--changes-only`. Results with a missing side are incomparable. Each row distinguishes unique Treeherder jobs from the trial count used by the website. Markdown is the default, and `--json` includes the full platform names, scores, signature IDs, and structured diagnostics.

Drill into one or more parent signatures with repeated `--signature` and `--subtests`, or use `--suite` and `--subtest` to find the same subtest across platforms. `--subtest-counts` fetches counts for the displayed suite rows. `--sort magnitude` ranks Mann–Whitney results by absolute Cliff's delta as the website does within its groups. Use `--sort delta` for the absolute percentage change or `--sort significance` for the reported p-value. Append `|asc` or `|desc` in quotes to override the direction.

`--matrix` groups subtests across platforms for one suite and framework. It uses the website's agreement labels. The default shows tests with at least one flagged change and keeps the other platforms alongside it. `--all` includes unflagged tests, and `--limit` counts whole tests in order of their first ranked cell. The overview counts individual platform results. Agreement considers only platforms with comparable data. A missing cell reads `N/A`. In JSON, `matrix.tests` contains the grouped rows and each row's cells follow `matrix.columns` in order. Use `--subtest NAME` without `--matrix` for detailed evidence.

`--spread` shows the minimum, first quartile, median, third quartile and maximum for the selected trials. Quartiles use linear interpolation. For Mann-Whitney, PerfCompare calculates the percentage change from run medians, while the trial distribution and backend statistics use replicates. A run score can appear once per replicate. The two medians can differ. The website's separate normality check on run scores appears as `runNormality` in the diagnostics.

`--details` adds compact diagnostics. Add `--link` for historical graphs in Markdown. JSON retains full diagnostic fields and historical graph links. `--modes` uses the website's default KDE settings. `--raw` adds the original run scores, replicates, and job IDs. `--job-check` uses one published run score per job when the scores and IDs align, and reports per-side medians and a two-sided exact rank-permutation p-value for up to 50 pooled jobs. That p-value is nominal, assumes job scores are exchangeable under the null, and is reported separately from PerfCompare's test result.

`--sensitivity` includes `--job-check` and two descriptive checks. The first reports the range of median percentage changes after omitting each job in turn, one side at a time. The second compares the pooled replicate median change before and after dropping each job's first listed replicate. It counts how often that first value is strictly lower than every other value in the same job. This check requires aligned IDs and at least two replicates per job. Listing order alone does not establish execution order or a warm-up effect. Neither check changes PerfCompare's verdict.

When some framework requests fail, the CLI emits the available rows and reports the failed requests on stderr and in the JSON `warnings` field. A request failure gives a nonzero exit status.

### Building the CLI

Use Node 22 in the checkout. Run `npm ci` and `npm run build:cli`. Use `npm run cli -- compare BASE HEAD` or `node build-cli/perfcompare-cli.cjs "$URL"`. On Windows use `npm.cmd` if PowerShell blocks `npm.ps1`. Direct Node invocation avoids passing URLs through npm's shell.

`npm run test:cli` builds the bundle and runs the offline CLI tests. `npm run pack:cli` creates a standalone npm tarball in `build-cli/`. Install it with `npm install --global ./build-cli/mozilla-perfcompare-cli-0.1.0.tgz` using the filename printed by npm. The package has a separate version in `perfcompare-cli/package.json` and no runtime npm dependencies. The private website package is never included.

## Deployments

PerfCompare is hosted on Netlify, and is updated every time commits are pushed to the following branches:

| Branch Name | URL                                            | Description                                 |
| ----------- | ---------------------------------------------- | ------------------------------------------- |
| production  | https://perf.compare/                          | Production branch, updated every 1-2 weeks. |
| main        | https://main--mozilla-perfcompare.netlify.app/ | This is the current development branch.     |

[More information about our deployment process](./Deployment.md)

## Setup

### Requirements

- [git](https://git-scm.com/book/en/v2/Getting-Started-Installing-Git)
- [nodejs](https://nodejs.org/en/download/), version 22.

### Installation

```
# Clone the repo
git clone https://github.com/mozilla/perfcompare.git
cd perfcompare

# Install node modules
npm install

# Runs on localhost:3000 by default
npm run dev
```

### Contributing

We welcome contributions to our project.

If you find an issue that you'd like to work on that is not assigned to anyone, leave a comment on the issue and request that it be assigned to you.

If you do not receive a response within 2-3 days, you can follow up in the #PerfCompare matrix channel.

After addressing the issue, ensure both tests and linting pass before submitting a pull request.

When submitting a pull request, please mention the bugzilla issue number in the PR title and description . For example, if you are creating a PR for issue XXX, create a PR as below

```
Bug-XXX: Short description of the issue being fixed

Description of the issue being fixed and how the PR addresses it.

Fixes [Bug-XXX](https://bugzilla.mozilla.org/show_bug.cgi?id=XXX)
```

Once the PR is created, please link the PR to the corresponding bugzilla issue by pasting the PR link as an
attachment in the bugzilla issue.

---

#### Contributors

> Submit your pull requests to the `main` branch.

---

We recommend the following workflow to contribute to PerfCompare:

1. [Set an upstream remote](https://docs.github.com/en/get-started/getting-started-with-git/managing-remote-repositories/) that points to the project [repository](https://github.com/mozilla/perfcompare.git), and an 'origin' remote that points to your fork.
2. To keep your fork up-to-date, use `git rebase upstream` rather than merging. This causes fewer merge conflicts and keeps the git history cleaner.

```
# Git commands for keeping your branch up to date with the latest main
git fetch upstream
git rebase upstream/main
git push --force origin <local branch>
```

### Running all validators and tests

The following command will run nearly all the checks we have:

```
npm run test-all
```

It's handy to run before pushing your code to a pull request, so that you're
sure that it obeys the rules we have in place.

The following command:

```
npm run fix-all
```

will automatically fix some of the errors.

If you want to run just specific tests, please read below.

### Validating JavaScript

We run our JavaScript code in the frontend through [ESLint](https://eslint.org/) to ensure that new code has a consistent style and doesn't suffer from common errors.

```
# To run ESLint by itself, you may run the lint task:
npm run lint

# Automatically fix linting issues found (where possible):
npm run lint:fix

# Checking formatting issues with Prettier:
npm run format:check

# Automatically fix format issues found (where possible):
npm run format
```

ESLint and Prettier are usually integrated within your code editor and should
run automatically when you edit a file.

### Running Tests

Tests can be run with the following commands:

```
npm run test

# Run tests and watch for changes
npm run test:watch

# Run tests with coverage
npm run test:coverage
```

#### Snapshot Tests

When making changes to the UI, snapshots should also be updated to match. Snapshot tests
ensure no UI changes occur unexpectedly.

After manually verifying the UI renders as intended, run the following command to update
snapshots:
`npm run test:update`

Snapshot files should be included in your pull request(s).

## Feedback

You can submit feedback by [filing a bug on Bugzilla, on the component Testing::PerfCompare](https://bugzilla.mozilla.org/enter_bug.cgi?product=Testing&component=PerfCompare&status_whiteboard=[pcf]). You can also find us on Element (ex-Matrix) on the [#perfcompare](https://matrix.to/#/#perfcompare:mozilla.org) or [#perfcompare-user-research](https://matrix.to/#/#perfcompare-user-research:mozilla.org) channels, as well as on Slack on the [#perfcompare](https://join.slack.com/share/enQtNDEwODYxNzEwMTE3MC1hZWM0NzkwZjZmYjkyNTBhNDRlYTIxNWMxNDMzNjQ1OWEwYmVhMDBmYjM4OWVlZDg4NjE5NWJhMmQ5NGFjMDll) channel.
