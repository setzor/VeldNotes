#!/usr/bin/env node
// Generates the Tauri updater manifest (latest.json) for a published release
// and uploads it as a release asset. The app's updater endpoint points at
// https://github.com/<repo>/releases/latest/download/latest.json.
//
// Usage: node scripts/generate-latest-json.mjs <tag>
// Requires: gh CLI authenticated, and the release to contain the signed
// AppImage + NSIS artifacts (built with createUpdaterArtifacts enabled and
// TAURI_SIGNING_PRIVATE_KEY set).

import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const tag = process.argv[2];
if (!tag) {
  console.error("usage: node scripts/generate-latest-json.mjs <tag>");
  process.exit(1);
}

const repo = process.env.GITHUB_REPOSITORY ?? "setzor/VeldNotes";
const version = tag.replace(/^v/, "");
const tmp = mkdtempSync(join(tmpdir(), "veldnotes-updater-"));

function gh(args, options = {}) {
  return execFileSync("gh", args, { encoding: "utf-8", ...options });
}

const release = JSON.parse(
  gh(["release", "view", tag, "--repo", repo, "--json", "assets,body"]),
);
const assetNames = release.assets.map((a) => a.name);

function findAsset(predicate, description) {
  const name = assetNames.find(predicate);
  if (!name) {
    throw new Error(`no ${description} asset found in release ${tag}`);
  }
  return name;
}

function downloadAsset(name) {
  gh([
    "release",
    "download",
    tag,
    "--repo",
    repo,
    "--pattern",
    name,
    "--dir",
    tmp,
    "--clobber",
  ]);
  return readFileSync(join(tmp, name), "utf-8");
}

const appImage = findAsset((n) => n.endsWith(".AppImage"), "AppImage");
const nsisSetup = findAsset((n) => n.endsWith("-setup.exe"), "NSIS setup");

for (const asset of [appImage, nsisSetup]) {
  if (!assetNames.includes(`${asset}.sig`)) {
    throw new Error(
      `missing signature asset ${asset}.sig — was the release built with TAURI_SIGNING_PRIVATE_KEY set?`,
    );
  }
}

const manifest = {
  version,
  notes: release.body ?? "",
  pub_date: new Date().toISOString(),
  platforms: {
    "linux-x86_64": {
      url: `https://github.com/${repo}/releases/download/${tag}/${appImage}`,
      signature: downloadAsset(`${appImage}.sig`).trim(),
    },
    "windows-x86_64": {
      url: `https://github.com/${repo}/releases/download/${tag}/${nsisSetup}`,
      signature: downloadAsset(`${nsisSetup}.sig`).trim(),
    },
  },
};

const manifestPath = join(tmp, "latest.json");
writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + "\n");
console.log(`generated latest.json for ${tag} (version ${version})`);

gh([
  "release",
  "upload",
  tag,
  manifestPath,
  "--repo",
  repo,
  "--clobber",
]);
console.log("uploaded latest.json to release");
