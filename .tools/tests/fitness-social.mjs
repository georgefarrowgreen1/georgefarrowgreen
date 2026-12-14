// Run with Node 24 and Playwright. Both Fitness clients, real Social handlers,
// a disposable SQLite account store and a second member acting independently.
import { chromium, webkit } from "playwright";
import { existsSync } from "node:fs";
import assert from "node:assert/strict";
import { fixture } from "./unit/fixtures/fitness-social.mjs";
import { socialImage } from "../../functions/_fit-social.js";
import { routeFitness, meAnswer } from "./mocks/fitnessmock.mjs";
import { serveKit, KIT } from "./roofkit/serve.mjs";

const OUT = process.env.SOCIAL_SHOTS;
const a = "maya-internal",
  b = "u-kit-0001";
async function exercise(engine, hub, width, theme) {
  const name = [engine.name(), hub ? "hub" : "standalone", width, theme].join("-");
  const { env, run, sql } = await fixture(b);
  await run(a, "enable");
  const maya = (await run(a)).me.id;
  const { id: club } = await run(a, "createClub", {
    name: "Norfolk Velo",
    place: "Holt",
    sport: "ride",
    goal: 500,
    about: "Sunday rides through the lanes. Everyone welcome.",
  });
  const { id: event } = await run(a, "createEvent", {
    club,
    sport: "ride",
    title: "Coast & country loop",
    place: "Holt Country Park",
    distance: 56200,
    pace: "24–26 km/h",
    description: "A steady ride to the coast, with a café stop at halfway.",
    start: Date.now() + 86400000,
    end: Date.now() + 98000000,
  });
  const { id: post } = await run(a, "post", {
    activity: "maya-act",
    title: "Back on the lanes",
    caption: "Found a quiet loop past the mill.",
    scope: "club",
    club,
    plot: true,
  });
  const browser = await engine.launch(engine === chromium ? { executablePath: process.env.CHROMIUM } : {}),
    errors = [];
  const base = hub ? KIT : "https://fitness.localhost";
  const ctx = await browser.newContext({
    serviceWorkers: "block",
    viewport: { width, height: width < 700 ? 844 : 930 },
    colorScheme: theme,
    locale: "en-GB",
    isMobile: width < 700,
    hasTouch: width < 700,
  });
  await ctx.addInitScript(() => {
    localStorage.setItem("fitness:welcomed", "true");
    localStorage.setItem("fitness:asked", String(new Date().setHours(0, 0, 0, 0)));
  });
  if (hub) await serveKit(ctx);
  else
    await ctx.route("**/*", (r) => {
      const { pathname, origin } = new URL(r.request().url());
      const path = new URL(
        "../../fitness/" + (pathname === "/" ? "index.html" : pathname.slice(1)),
        import.meta.url,
      ).pathname;
      if (pathname === "/version") return r.fulfill({ json: { build: null } });
      return origin === base && existsSync(path)
        ? r.fulfill({ path })
        : r.fulfill({ status: 404, body: "missing" });
    });
  await routeFitness(ctx, base, { me: { ...meAnswer(), name: "Alex Jones", id: b, handle: "alex" } });
  await ctx.route(base + "/api/session", (r) =>
    r.fulfill({ json: { signedIn: true, user: { id: b, name: "Alex Jones" } } }),
  );
  await ctx.route(base + "/api/fitness/social**", async (r) => {
    try {
      if (r.request().method() === "GET") {
        const response = await socialImage(env, b, new URL(r.request().url()).searchParams.get("id"));
        return await r.fulfill({
          headers: Object.fromEntries(response.headers),
          body: Buffer.from(await response.arrayBuffer()),
        });
      }
      const { op, ...body } = r.request().postDataJSON();
      assert.equal(body.owner, b);
      await r.fulfill({ json: await run(b, op, body) });
    } catch (err) {
      errors.push(String(err));
      await r.fulfill({ status: err.status || 500, json: { error: err.message } });
    }
  });
  const p = await ctx.newPage();
  p.setDefaultTimeout(6500);
  p.on("pageerror", (err) => errors.push(err.stack || err.message));
  p.on("console", (m) => {
    if (m.type() === "error" && !/Failed to load resource|status of 40/.test(m.text()))
      errors.push(m.text().slice(0, 130));
  });
  const shot = async (key) => {
    if (OUT) {
      await p.waitForTimeout(260);
      await p.screenshot({ path: OUT + "/" + name + "-" + key + ".png" });
    }
  };
  const done = async () => {
    await p.locator("[data-context][aria-busy]").waitFor({ state: "detached" });
  };
  const click = async (key) => {
    await done();
    const prefix = (await p.locator("dialog#sheet[open]").count()) ? "dialog#sheet " : "";
    await p
      .locator(prefix + '[data-do="' + key + '"]:visible')
      .first()
      .click();
    await done();
  };
  const noOverflow = async () =>
    assert(
      await p.evaluate(
        () =>
          document.documentElement.scrollWidth <= innerWidth + 1 &&
          Array.from(document.querySelectorAll("[data-context]")).every(
            (h) => h.scrollWidth <= h.clientWidth + 1,
          ),
      ),
    );
  try {
    if (hub) {
      await p.goto(KIT + "/?module=/fitness/roof/fitness.js&apps=weather,fitness");
      await p.waitForFunction(() => !!window.kit?.ready);
      await p.evaluate(() => window.kit.F.nav.go("/fitness/#social"));
    } else await p.goto(base + "/#social");
    await p.locator('[data-do="enable"]').waitFor();
    await noOverflow();
    await shot("welcome");
    await click("enable");
    await click("search");
    await click("profile " + maya);
    await click("follow " + maya);
    const alex = (await run(b)).me.id;
    await run(a, "approve", { id: alex });
    await click("close");
    await click("tab clubs");
    await shot("clubs");
    await click("joinClub " + club);
    await click("club " + club);
    await click("board " + club);
    await click("compete " + club);
    await p.locator("dialog#sheet").getByText("Leave challenge", { exact: true }).waitFor();
    await shot("board");
    await click("close");
    await click("tab events");
    await shot("events");
    await click("event " + event);
    await p.locator("[name=calendar]").check();
    await shot("event");
    await click("join " + event);
    assert.equal((await run(b)).events[0].inCalendar, 1);
    await click("chat " + event);
    await p.locator("#replyBox").fill("See you by the gates.");
    await p.locator("#reply button").click();
    await done();
    assert.equal((await run(a, "thread", { id: event, event: true })).messages.length, 1);
    await shot("chat");
    await p.locator('[data-do^="removeMessage "]').click();
    await done();
    assert.equal((await run(a, "thread", { id: event, event: true })).messages.length, 0);
    await click("undo");
    assert.equal((await run(a, "thread", { id: event, event: true })).messages.length, 1);
    await click("close");
    await click("tab following");
    await click("heart " + post);
    await click("save " + post);
    assert.equal((await run(b, "saved")).posts[0].id, post);
    await click("compose");
    await click("choose alex-act");
    await p.locator('[name="caption"]').fill("First ride back. A little windy on the return.");
    assert.equal(await p.locator("[name=audience]").inputValue(), "private");
    await p.locator("[name=audience]").selectOption("friends");
    await p.locator("[name=plot]").check();
    await p
      .locator("[name=picture]")
      .setInputFiles(new URL("../../fitness/social-hills.jpg", import.meta.url).pathname);
    await p.locator('[alt="Photo preview"]').waitFor();
    await shot("edit");
    await click("preview");
    await shot("preview");
    await click("post");
    const own = (await run(b)).posts.find((x) => x.author.id === alex);
    assert(own.photo && own.shape);
    assert.equal(own.scope, "friends");
    await p.waitForFunction(
      () =>
        document.querySelector("[data-context]").shadowRoot.querySelector('[alt="Activity photo"]')
          ?.naturalWidth === 900,
    );
    await noOverflow();
    await shot("feed");
    await click("more " + own.id);
    await click("onlyMe " + own.id);
    assert.equal((await run(b)).posts.find((x) => x.id === own.id).scope, "private");
    await click("tab clubs");
    await click("newClub");
    await p.locator("#clubForm [name=name]").fill("City Striders");
    await p.locator("#clubForm [name=place]").fill("Norwich");
    await p.locator("#clubForm [name=sport]").selectOption("run");
    await click("createClub");
    const city = (await run(b)).clubs.find((x) => x.mine);
    assert.equal(city.sport, "run");
    await click("newEvent " + city.id);
    const eventField = (name) => p.locator("#eventForm [name=" + name + "]");
    await eventField("title").fill("Morning 5K");
    await eventField("place").fill("Park gates");
    await eventField("start").fill(new Date(Date.now() + 172800000).toISOString().slice(0, 16));
    await eventField("distance").fill("5");
    await eventField("pace").fill("Social pace");
    await shot("new-event");
    await click("createEvent");
    const planned = (await run(b)).events.find((x) => x.mine);
    assert.equal(planned.sport, "run");
    await click("cancel " + planned.id);
    await click("doCancel " + planned.id);
    assert.equal((await run(a)).events.length, 1);
    if (hub) await p.evaluate(() => window.kit.F.nav.go("/fitness/#routes"));
    else
      await p
        .getByRole("button", { name: /^Routes/ })
        .first()
        .click();
    await p.getByRole("button", { name: "Saved social routes" }).click();
    await p.locator("dialog#sheet").getByText("Back on the lanes", { exact: true }).waitFor();
    await click("close");
    await click("tab following");
    await click("filter");
    await click("filter run");
    await noOverflow();
    assert.deepEqual(errors, []);
    console.log("PASS", name);
  } catch (err) {
    await shot("error");
    console.error(
      name,
      errors.slice(0, 4),
      await p.evaluate(() => {
        const r = document.querySelector("[data-context]")?.shadowRoot;
        return [
          location.href,
          document.body.innerText.slice(0, 260),
          r?.querySelector("#app")?.innerText.slice(0, 275),
          r?.querySelector("#sheet")?.innerText.slice(-320),
        ];
      }),
    );
    throw err;
  } finally {
    await browser.close();
    sql.close();
  }
}
await exercise(chromium, true, 390, "dark");
await exercise(chromium, false, 1280, "light");
if (!process.env.CHROMIUM_ONLY) await exercise(webkit, false, 320, "dark");
