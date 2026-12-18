// The Fitness and Astra pages name one Mac installer. Shipping that name is not
// enough: the file has to be on a published GitHub release. This module is the
// check, and the rule for which published asset to use when the named one is absent.
import { pathToFileURL } from "node:url";
import { macImage, macRelease } from "../../fitness/ui.js";

export const MAC_REPO = "georgefarrowgreen1/georgefarrowgreen";

export function macAssetUrl(tag, image) {
  return `https://github.com/${MAC_REPO}/releases/download/${tag}/${image}`;
}

export function pinnedMacDownload() {
  const version = /^Astra-(\d+\.\d+\.\d+)-universal\.dmg$/.exec(macImage)?.[1];
  const tag = macRelease.match(/\/download\/([^/]+)\/$/)?.[1];
  if (!version || !tag) throw new Error("Fitness Mac download is not a versioned release asset.");
  return { version, tag, image: macImage, url: macRelease + macImage, beta: /-beta(?:\.|$)/.test(tag) };
}

function versionRank(version) {
  return version.split(".").map((part) => Number(part));
}

function compareVersions(a, b) {
  const left = versionRank(a), right = versionRank(b);
  for (let i = 0; i < 3; i++) {
    if (left[i] !== right[i]) return left[i] - right[i];
  }
  return 0;
}

// releases: GitHub's release objects (drafts ignored). preferred is pinnedMacDownload().
// A listed asset wins. Otherwise the newest published Astra-*-universal.dmg.
export function chooseMacDownload(releases, preferred = pinnedMacDownload()) {
  const published = (releases || []).filter((release) => release && !release.draft);
  const offer = (release, asset) => ({
    version: /^Astra-(\d+\.\d+\.\d+)-universal\.dmg$/.exec(asset.name)?.[1] || preferred.version,
    tag: release.tag_name,
    image: asset.name,
    url: asset.browser_download_url || macAssetUrl(release.tag_name, asset.name),
    beta: !!release.prerelease || /-beta(?:\.|$)/.test(release.tag_name || ""),
  });
  for (const release of published) {
    if (release.tag_name !== preferred.tag) continue;
    const asset = (release.assets || []).find((item) => item.name === preferred.image);
    if (asset) return offer(release, asset);
  }
  const found = [];
  for (const release of published) {
    for (const asset of release.assets || []) {
      if (/^Astra-\d+\.\d+\.\d+-universal\.dmg$/.test(asset.name || "")) found.push(offer(release, asset));
    }
  }
  found.sort((a, b) => compareVersions(b.version, a.version));
  return found[0] || null;
}

async function statusOf(url) {
  const response = await fetch(url, { method: "GET", redirect: "follow", headers: { Range: "bytes=0-0" } });
  return response.status;
}

async function latestFromGitHub() {
  const response = await fetch(`https://api.github.com/repos/${MAC_REPO}/releases?per_page=100`, {
    headers: { Accept: "application/vnd.github+json", "User-Agent": "astra-mac-download-check" },
  });
  if (!response.ok) throw new Error(`GitHub releases list returned ${response.status}.`);
  return chooseMacDownload(await response.json());
}

export async function assertPinnedMacDownloadPublished() {
  const pinned = pinnedMacDownload();
  const status = await statusOf(pinned.url);
  if (status >= 200 && status < 300) return pinned;
  const fallback = await latestFromGitHub().catch(() => null);
  const hint = fallback ? ` The latest published installer is ${fallback.url}.` : "";
  throw new Error(`Fitness Mac download ${pinned.url} returned ${status}.${hint}`);
}

const invoked = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (invoked) {
  assertPinnedMacDownloadPublished()
    .then((pinned) => { console.log(`Mac download is published: ${pinned.url}`); })
    .catch((error) => { console.error(error.message); process.exit(1); });
}
