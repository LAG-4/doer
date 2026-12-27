const assert = require("node:assert/strict");
const { existsSync, readFileSync } = require("node:fs");
const { join } = require("node:path");
const { test } = require("node:test");
const { parse } = require("yaml");

const source = readFileSync(join(__dirname, "../workflows/release.yml"), "utf8");
const workflow = parse(source);
const jobs = workflow.jobs;

function dependsOn(job, prerequisite, visited = new Set()) {
  assert.ok(jobs[job], `Unknown release dependency: ${job}`);
  if (visited.has(job)) return false;
  visited.add(job);
  const dependencies = [].concat(jobs[job].needs ?? []);
  return (
    dependencies.includes(prerequisite) ||
    dependencies.some((dependency) => dependsOn(dependency, prerequisite, visited))
  );
}

test("release builds and publishers wait for successful quality checks", () => {
  for (const job of ["build", "publish_cli", "release"]) {
    assert.ok(dependsOn(job, "quality"), `${job} must wait for quality`);
    assert.doesNotMatch(jobs[job].if ?? "", /always\(\)/);
    assert.equal(jobs[job]["continue-on-error"], undefined);
  }
  assert.ok(
    dependsOn("build", "build_wsl_runtime"),
    "WSL archive must exist before desktop builds",
  );
  assert.ok(dependsOn("build_wsl_runtime", "quality"), "WSL builds wait for quality");
  assert.match(jobs.build.if, /needs\.build_wsl_runtime\.result == 'success'/);
  assert.ok(dependsOn("release", "publish_cli"), "CLI must publish before desktop release");
  assert.equal(jobs.quality["continue-on-error"], undefined);
  const commands = (job) => jobs[job].steps.map((step) => step.run ?? "").join("\n");
  assert.match(commands("quality"), /vp run check/);
  for (const job of ["quality_test", "quality_test_web", "quality_test_server"]) {
    assert.ok(dependsOn("build_wsl_runtime", job), `builds must wait for ${job}`);
    assert.equal(jobs[job]["continue-on-error"], undefined);
    assert.match(commands(job), /vp run .*test/);
  }
});

test("fork releases do not depend on upstream hosted services", () => {
  assert.doesNotMatch(
    source,
    /relay_public_config|needs\.relay|environment:\s*\n\s*name: production/,
  );
  assert.equal(workflow.concurrency.group, "release-stable");
  assert.equal(workflow.concurrency["cancel-in-progress"], false);
  assert.equal(workflow.on.schedule, undefined);
  assert.ok(workflow.on.workflow_dispatch);
  assert.ok(workflow.on.push.tags.includes("v*.*.*"));
  assert.doesNotMatch(source, /pingdotgg\/t3code|finalize:/);
});

// Upstream moves and deletes scripts; the release only finds out after its tag is public.
test("every script the release runs exists", () => {
  const scripts = Object.values(jobs)
    .flatMap((job) => job.steps ?? [])
    .flatMap((step) => [
      ...(step.run ?? "").matchAll(/(?:node|vp test run) ([\w./-]+\.(?:ts|mjs|cjs|js))\b/g),
    ])
    .map((match) => match[1])
    .filter((script) => !script.includes("node_modules/"));
  assert.ok(scripts.length > 0);
  for (const script of scripts) {
    assert.ok(existsSync(join(__dirname, "../..", script)), `${script} does not exist`);
  }
});
