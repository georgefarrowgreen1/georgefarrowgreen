import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { chooseMacDownload, macAssetUrl, pinnedMacDownload } from "../mac-download.mjs";
import { macBeta, macVersion } from "../../../fitness/ui.js";

const asset = (name) => ({ name, browser_download_url: `https://example.test/${name}` });
const release = (tag, names, extra = {}) => ({ tag_name: tag, draft: false, prerelease: true, assets: names.map(asset), ...extra });

test("the pinned Mac download is the version Fitness names", () => {
  const pinned = pinnedMacDownload();
  assert.equal(pinned.version, "12.0.1");
  assert.equal(pinned.url, macAssetUrl("astra-mac-v12.0.1", "Astra-12.0.1-universal.dmg"));
  assert.equal(pinned.beta, false);
});

test("a published preferred asset is the one the page should offer", () => {
  const preferred = pinnedMacDownload();
  const chosen = chooseMacDownload([
    release("astra-mac-v11.0.0-beta.1", ["Astra-11.0.0-universal.dmg"]),
    release(preferred.tag, [preferred.image]),
  ], preferred);
  assert.equal(chosen.url, `https://example.test/${preferred.image}`);
  assert.equal(chosen.version, "12.0.1");
});

test("an unpublished preferred release falls back to the newest published installer", () => {
  const preferred = { ...pinnedMacDownload(), tag: "astra-mac-v99.0.0-beta.1", image: "Astra-99.0.0-universal.dmg", version: "99.0.0" };
  const chosen = chooseMacDownload([
    release("astra-mac-v11.0.0-beta.1", ["Astra-11.0.0-universal.dmg", "SHA256SUMS"]),
    release("astra-mac-v10.3.2-beta.1", ["Astra-10.3.2-universal.dmg"]),
    { tag_name: "astra-mac-v12.0.0-beta.1", draft: true, prerelease: true, assets: [asset("Astra-12.0.0-universal.dmg")] },
  ], preferred);
  assert.equal(chosen.version, "11.0.0");
  assert.equal(chosen.image, "Astra-11.0.0-universal.dmg");
});

test("no published installer is not reported as a download", () => {
  assert.equal(chooseMacDownload([{ tag_name: "notes", draft: false, assets: [] }], pinnedMacDownload()), null);
});

test("the Mac build is 12.0.2 and the public download stays the published installer", () => {
  const release = JSON.parse(readFileSync(new URL("../../astra-mac/release.json", import.meta.url), "utf8"));
  const notes = readFileSync(new URL("../../astra-mac/CHANGELOG.md", import.meta.url), "utf8");
  assert.equal(release.version, "12.0.2");
  assert.equal(release.build, "120200");
  assert.equal(release.beta, false);
  assert.equal(macBeta, false);
  assert.equal(macVersion, "12.0.1", "the site keeps offering the published 12.0.1 disk until 12.0.2 is uploaded");
  assert.match(notes, /^## 12\.0\.2$/m);
  assert.match(notes, /geo@inflite\.ai|georgefarrowgreen\.com\/contact/);
});
