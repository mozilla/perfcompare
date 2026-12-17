# perfcompare-cli

Compare Firefox performance results from the command line. Paste a
[PerfCompare](https://perf.compare) link or two revisions, and get the same
table the website shows, as Markdown or JSON.

It reads Treeherder and Lando directly. No account, no configuration.

```sh
perfcompare-cli "$PERFCOMPARE_URL"
perfcompare-cli --help
```

Requires Node 22 or newer. Until the package is published to npm, build it from
a checkout (see [Building from source](#building-from-source)).

## What it is

The command-line half of PerfCompare, built from the website's own modules: the
same statistical summaries, the same platform, status, magnitude, significance
and confidence filters, and the same KDE mode comparison. An answer here and the
same comparison on the website cannot disagree. Use `--link` to print a link
back to it.

There is one command. The flags choose how deep to look:

| Flags                           | Answers                                                  |
| ------------------------------- | -------------------------------------------------------- |
| _(none)_                        | which tests improved or regressed?                       |
| `--all`, `--changes-only`       | every matching row, or only the flagged ones             |
| `--subtests`, `--subtest NAME`  | which subtests moved, for a suite, signature or name?    |
| `--subtest-counts`              | how many subtests changed under each suite row?          |
| `--matrix`                      | did the same subtest move on every platform?             |
| `--spread`                      | what do the trials on each side look like?               |
| `--details`, `--modes`, `--raw` | the diagnostics, KDE modes, and raw runs behind a row    |
| `--job-check`                   | does the change hold with one score per Treeherder job?  |
| `--sensitivity`                 | does it depend on a single job, or on a first replicate? |
| `--json`                        | the full structured result, for piping                   |

Comparisons can be given three ways:

```sh
perfcompare-cli "https://perf.compare/compare-lando-results?landoInstance=lando-prod-2025&baseLando=132997&newLando=132998&baseRepo=try&newRepo=try&framework=13"
perfcompare-cli --rev1 BASE_HASH --rev2 HEAD_HASH
perfcompare-cli compare BASE_HASH HEAD_HASH --framework browsertime
```

## A worked investigation

```sh
# 1. What changed? Flagged improvements and regressions, with counts for the rest.
perfcompare-cli "$URL"

# 2. Which subtests of one suite moved, and on which platforms?
perfcompare-cli "$URL" --suite sp3 --matrix

# 3. Drill into one subtest across platforms, with the website link.
perfcompare-cli "$URL" --suite sp3 --subtest TodoMVC-React-Complex-DOM/total --exact --link

# 4. What do the trials look like, and are there several modes?
perfcompare-cli "$URL" --signature SIGNATURE_ID --spread --details --modes

# 5. Before acting on it: does it survive per-job and leave-one-out checks?
perfcompare-cli "$URL" --suite sp3 --subtest chartjs --sensitivity
```

Repeating the query is cheap: responses are cached, so narrowing a search
doesn't refetch.

## Before you trust a comparison

`--job-check` uses one published run score per job, when the scores and job IDs
line up. It reports per-side medians and a two-sided exact rank-permutation
p-value for up to 50 pooled jobs. That p-value is nominal and assumes job scores
are exchangeable under the null. It is reported next to PerfCompare's result,
not in place of it.

`--sensitivity` adds two descriptive checks to `--job-check`:

- **Leave one out:** the range of median percentage changes after omitting each
  job in turn, one side at a time.
- **First replicate:** the pooled replicate median change before and after
  dropping each job's first listed replicate, and how often that first value is
  lower than every other value in its job. Needs aligned job IDs and at least
  two replicates per job. Listing order alone doesn't establish execution order
  or a warm-up effect.

Neither check changes PerfCompare's verdict.

`--spread` shows the minimum, quartiles (linear interpolation), median and
maximum of the trials. For Mann-Whitney, the website computes the percentage
change from run medians, while the trial distribution and backend statistics
use replicates. A run score can appear once per replicate, so the two medians
can differ. The website's normality check on run scores appears as
`runNormality` in the diagnostics.

## How links and flags map

- **Links:** revision, Lando, subtest and cross-platform comparison URLs all
  work, including the links the CLI prints. A cross-platform link shows the
  matrix by default. Lando job IDs are resolved, and the link's repositories, frameworks, test, search and sort
  are used. Filters apply for the columns visible in the linked table, including
  advanced columns. A suite link's search and filters select the suite rows when
  drilling into subtests. Unsupported filters and sorts produce notes. Browser
  cookies are not read, and generated links ignore the recipient's saved table
  settings.
- **Revisions:** full hashes or unambiguous prefixes. Both repositories default
  to `try`, and all frameworks are queried unless `--framework` is repeated.
- **Matching:** `--suite`, `--platform` and `--subtest` match substrings,
  ignoring case. `--exact` makes all three match whole names: use the complete
  subtest name, including any `/total` suffix, and the full Treeherder platform
  name from the JSON. The `sp3` alias still works.
- **Test:** `--use-test` wins, then the link's `test_version`, then the
  website's default (Mann-Whitney U). The output says which was used
  (`testSource` in JSON). `--list-tests` lists the choices.
- **Sorting:** `--sort magnitude` ranks Mann-Whitney results by absolute Cliff's
  delta, as the website does. `delta` sorts by absolute percentage change and
  `significance` by p-value. Append `|asc` or `|desc`, in quotes, to override
  the direction.
- **Matrix:** groups subtests across platforms for one suite and framework,
  using the website's agreement labels. By default it shows tests with at least
  one flagged change. `--all` adds the rest, and `--limit` counts whole tests.
  A missing cell reads `N/A`.
- **Rows:** profiled jobs are hidden unless `--show-profiling` is passed.
  Results with a missing side are incomparable. Each row distinguishes unique
  Treeherder jobs from the trial count the website uses. `--limit` applies after
  filtering and sorting.

## Notes that save a round trip

- `--json` includes full platform names, scores, signature IDs, structured
  diagnostics, historical graph links and the comparison `url`.
- **Cache:** Lando resolutions are kept for 24 hours, revision prefixes for 10
  minutes, and comparison and subtest responses for 2 minutes. `--refresh`
  refetches, for example after retriggering jobs. `--no-cache` skips the disk
  entirely. Cache files include raw results. They live under
  `PERFCOMPARE_CLI_CACHE_DIR`, or `perfcompare-cli` in `XDG_CACHE_HOME`,
  Windows `LOCALAPPDATA`, or `~/.cache`.
- **Partial failures:** when some framework requests fail, the available rows
  are still printed. The failures go to stderr and the JSON `warnings` field,
  and the exit status is nonzero.
- **PowerShell:** pipe the URL through stdin to keep its query parameters
  intact. The npm-generated `.cmd` launcher works when script execution is
  blocked.

  ```powershell
  $URL | perfcompare-cli.cmd - --suite sp3 --matrix
  Get-Clipboard | perfcompare-cli.cmd - --all
  ```

## Building from source

In a checkout of [mozilla/perfcompare](https://github.com/mozilla/perfcompare),
with Node 22:

```sh
npm ci
npm run build:cli                         # bundles build-cli/perfcompare-cli.cjs
node build-cli/perfcompare-cli.cjs "$URL" # or: npm run cli -- compare BASE HEAD
npm run test:cli                          # build, then run the offline tests
npm run pack:cli                          # standalone tarball in build-cli/
npm install --global ./build-cli/mozilla-perfcompare-cli-*.tgz
```

Calling Node directly avoids passing URLs through npm's shell. On Windows, use
`npm.cmd` if PowerShell blocks `npm.ps1`.

The source is in `src/cli/`. The package has its own version in
`perfcompare-cli/package.json` and no runtime dependencies. The website package
is never included.

MPL-2.0.
