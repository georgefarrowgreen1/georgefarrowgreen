// Run with Node 24 and Playwright. Both Fitness clients, real Fitness + handlers,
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
  sql.prepare("UPDATE fx_acts SET start=? WHERE user_id=?").run(Date.now() - 86400000, a);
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
  if (process.env.SOCIAL_MINIFIED) {
    const prefix = base + (hub ? "/fitness/" : "/");
    await ctx.route(prefix + "**", r => {
      const path = new URL(r.request().url()).pathname;
      const file = hub ? path.slice("/fitness/".length) : path.slice(1);
      const built = new URL("../../min/fitness/" + file, import.meta.url).pathname;
      if (!/^[a-z0-9/-]+\.(?:js|css)$/i.test(file) || !existsSync(built)) return r.fallback();
      return r.fulfill({ path: built });
    });
  }
  const account = meAnswer();
  const recording = sql.prepare("SELECT id, start, sport, name, sum FROM fx_acts WHERE user_id=?").get(b);
  account.acts.unshift({ ...recording, sum: JSON.parse(recording.sum), type:"fit", file:"morning.fit", device:"Garmin Edge 840" });
  await routeFitness(ctx, base, { me: { ...account, name: "Alex Jones", id: b, handle: "alex" } });
  await ctx.route(base + "/api/session", (r) =>
    r.fulfill({ json: { signedIn: true, user: { id: b, name: "Alex Jones" } } }),
  );
  let interruptThread = false;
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
      if (interruptThread && op==="thread") {
        interruptThread=false;
        return await r.fulfill({status:408,json:{error:"Timeout"}});
      }
      await r.fulfill({ json: await run(b, op, body) });
    } catch (err) {
      errors.push(String(err));
      await r.fulfill({ status: err.status || 500, json: { error: err.message } });
    }
  });
  await ctx.route(base + "/api/fitness/routes/places", async r => {
    assert.equal(r.request().headers()["x-inflite-route-owner"],b);
    assert.equal(r.request().postDataJSON().name,"Norwich");
    await r.fulfill({ json:{places:[{label:"Norwich, Norfolk",point:[1.29,52.63]}]} });
  });
  const p = await ctx.newPage();
  const wake = () => p.evaluate(() => window.dispatchEvent(new Event("focus")));
  const nextRead = () => p.waitForResponse(res =>
    res.url() === base + "/api/fitness/social" && res.request().postDataJSON()?.op === "read");
  p.setDefaultTimeout(12000);
  await p.addInitScript(()=>Object.defineProperty(navigator,"share",{value:async data=>{window.shared=data;}}));
  p.on("pageerror", (err) => errors.push(err.stack || err.message));
  p.on("console", (m) => {
    if (m.type() === "error" && !/Failed to load resource|status of 40/.test(m.text()))
      errors.push(m.text().slice(0, 130));
  });
  const shot = async (key) => {
    // Playwright injects an inline animation-sync stylesheet for WebKit screenshots.
    // Capture the strict InFlite shell with Chromium so WebKit can run it without that injection.
    if (OUT && !(engine === webkit && hub)) {
      await p.waitForTimeout(key === "feed" ? 3500 : 260);
      await p.screenshot({ caret:"initial", path: OUT + "/" + name + "-" + key + ".png" });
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
      await p.evaluate(() => window.kit.F.nav.go("/fitness/"));
    } else await p.goto(base + "/");
    const feed = p.getByRole("region", { name: "Activity feed" });
    const tabs = p.locator(hub ? '.fx-main-nav button' : '.tabbar button.tab:not(.side-only)');
    const primary = (i) => tabs.nth(i).click();
    await primary(3);
    await feed.locator('[data-recording="alex-act"]').waitFor();
    assert.deepEqual(await tabs.evaluateAll(nodes => nodes.map(n => n.title || n.textContent.trim())), ["Today","Train","Ride","Club","You"]);
    assert.equal((await run(b)).me, null);
    await noOverflow();
    await p.locator(".week .weekday").last().waitFor();
    await shot("private");
    await primary(4);
    await p.locator('.fx-personal [data-personal=progress][aria-current]').waitFor();
    const screen = id => p.locator(hub ? ".fx-sec[data-sec=" + id + "]:not([hidden]) > *" : ".t-" + id + ":visible");
    await screen("progress").first().waitFor();
    await shot("you");
    await p.locator(".fa-recap summary").click();
    await p.locator(".fa-recap dl").waitFor();
    await noOverflow();
    await p.locator(".fa-recap summary").click();
    await p.locator(".fa-graph button").last().press("ArrowLeft");
    await p.getByRole("heading", {name:"Last week",exact:true}).first().waitFor();
    await p.locator('.fa-stats button').nth(1).click();
    await p.locator('[data-personal=gallery]').click();
    await p.locator(".fa-gallery-status button").waitFor();
    await p.locator('[data-personal=more]').click();
    await p.locator(".fa-more").waitFor();
    await noOverflow();
    await shot("more");
    for (const section of ["activities","training","today"]) {
      // (Today and Train are tabs of their own; Activities is a page of You)
      if (section !== "activities") await primary(section === "training" ? 1 : 0);
      else {
        await p.locator('.fx-personal [data-personal="' + section + '"]').click();
        await p.locator('.fx-personal [data-personal="' + section + '"][aria-current]').waitFor();
      }
      await screen(section).first().waitFor();
      assert.equal(new URL(p.url()).hash, "#" + section);
      await noOverflow();
      if (section === "activities") {
        await p.locator(hub ? '[data-k=act][data-id=alex-act]' : '.t-activities').getByText(/Morning lanes/).first().waitFor();
        await shot("activities");
        if (hub || width < 1100) {
          const query=p.getByRole("searchbox",{name:"Search your activities"});
          await query.fill("Morning lanes");
          await p.locator(".fa-results button").first().waitFor();
          await query.fill("not-a-session");
          await p.getByText("0 activities",{exact:true}).first().waitFor();
          await query.fill("");
        }
      }
      if (section === "today") {
        const metrics = p.locator(".session.done .training-metrics:visible").first();
        await metrics.waitFor();
        assert.match(await metrics.textContent(), /Ascent268/);
      }
    }
    await primary(3);
    await click("joinPlus");
    await noOverflow();
    await shot("welcome");
    assert.equal(await p.locator('[data-do="enable"]').innerText(), "Join Fitness +");
    await click("enable");
    await click("profile " + maya);
    await click("follow " + maya);
    const alex = (await run(b)).me.id;
    await run(a, "approve", { id: alex });
    await wake();
    await p.locator("dialog#sheet").getByText("Unfollow",{exact:true}).waitFor();
    await click("close");
    await primary(3);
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
    await primary(3);
    await feed.locator('[data-post="' + post + '"]').waitFor();
    assert.equal(await feed.locator(".postSource").first().innerText(), "Norfolk Velo");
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
    assert.equal(await feed.locator('[data-recording="alex-act"]').count(), 0);
    const own = (await run(b)).posts.find((x) => x.author.id === alex);
    assert(own.photo && own.shape);
    assert.equal(own.scope, "friends");
    await p.waitForFunction(
      () =>
        document.querySelector("[data-context]").shadowRoot.querySelector('[alt="Activity photo"]')
          ?.naturalWidth === 900,
    );
    await noOverflow();
    await primary(4);
    await p.locator('[data-personal=gallery]').click();
    const photo = p.locator(".fa-pictures img").first();
    await photo.waitFor();
    await photo.evaluate(e => e.decode());
    await run(a,"follow",{id:alex});
    await run(b,"approve",{id:maya});
    await wake();
    await p.locator(".fa-follow").getByText("1 follower",{exact:true}).waitFor();
    assert.equal(await p.locator(".fa-pictures img").count(),1);
    await noOverflow();
    await shot("gallery");
    await p.getByRole("button",{name:"Share profile"}).first().click();
    const href = await p.evaluate(()=>window.shared.url);
    assert.equal(new URL(href).hash,"#feed=profile-"+alex);
    await photo.click();
    await p.locator('.fa-lightbox[open] button').first().click();
    await primary(3);
    await feed.locator('[data-post="' + own.id + '"]').waitFor();
    await shot("feed");
    if(hub) await p.evaluate(id=>window.kit.F.nav.section("fitness","feed",{arg:"profile-"+id}),maya);
    else await p.evaluate(id=>{location.hash="#feed=profile-"+id;},maya);
    await p.locator("dialog#sheet").getByText("Unfollow",{exact:true}).waitFor();
    await click("close");
    if (OUT && hub && engine === chromium) {
      await p.setViewportSize({ width, height: 1370 });
      await shot("timeline");
      await p.setViewportSize({ width, height: 844 });
    }
    assert.deepEqual(await feed.locator("article[data-post]").evaluateAll(els => els.map(el => el.dataset.post)), [own.id, post]);
    await click("filter");
    await p.getByRole("radio", { name: "Friends", exact:true }).check();
    await p.getByRole("radio", { name: "Rides" }).check();
    await noOverflow();
    await shot("filters");
    await click("applyFeed");
    await feed.locator('[data-do="clearFeed"].applied').waitFor();
    assert.deepEqual(await feed.locator("article[data-post]").evaluateAll(els => els.map(el => el.dataset.post)), [post]);
    await click("reloadFeed");
    await p.locator("[data-context].refreshing").waitFor({state:"detached"});
    await click("clearFeed");
    await feed.locator('[data-post="' + own.id + '"]').waitFor();
    // The second account changes the feed. No click on Refresh, no
    // replacement of unchanged media or loss of a partially written reply.
    const card = feed.locator('[data-post="' + post + '"]');
    await card.evaluate(node=>window.oldCard=node);
    await run(a,"heart",{id:post,on:true});
    if (engine !== chromium || !hub) await wake();
    await card.locator('[aria-label="Remove cheer · 2"]').waitFor({timeout:26000});
    assert.equal(await card.evaluate(node=>window.oldCard===node),true);
    const same=nextRead();
    await wake();
    assert.deepEqual(await (await same).json(),{unchanged:true});
    await click("comments " + post);
    await p.locator("#replyBox").fill("Still writing");
    await run(a,"send",{id:post,message:"c".repeat(32),body:"Great ride today!"});
    await wake();
    await p.locator(".thread").getByText("Great ride today!").waitFor();
    if (engine===chromium && hub) {
      interruptThread=true;
      await wake();
      await p.getByText("Reconnecting…",{exact:true}).waitFor();
      assert.equal(await p.locator(".thread").getByText("Great ride today!").count(),1);
      await p.evaluate(()=>window.dispatchEvent(new Event("online")));
      await p.getByText("Reconnecting…",{exact:true}).waitFor({state:"hidden"});
    }
    assert.equal(await p.locator("#replyBox").inputValue(),"Still writing");
    await click("close");
    await card.locator('[aria-label^="1 comment on"]').waitFor();
    await click("more " + own.id);
    await click("onlyMe " + own.id);
    assert.equal(await feed.locator('[data-post="' + own.id + '"]').count(), 0);
    assert.equal(await feed.locator('[data-recording="alex-act"]').count(), 1);
    assert.equal((await run(b, "feed", { person: alex })).posts.find((x) => x.id === own.id).scope, "private");
    await primary(3);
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
    await primary(2);
    const saved = p.getByRole("button", { name: "Saved Fitness + routes" });
    await saved.waitFor();
    await noOverflow();
    await shot("maps");
    await p.getByRole("searchbox",{name:"Search UK towns"}).fill("Norwich");
    await p.getByRole("button",{name:"Search map",exact:true}).click();
    await p.getByRole("button",{name:"Norwich, Norfolk"}).click();
    await p.locator(".fr-pin-list li").first().waitFor();
    await noOverflow();
    await p.getByRole("button", { name: "Find a loop", exact: true }).click();
    await noOverflow();
    await shot("routes");
    await saved.click();
    await p.locator("dialog#sheet").getByText("Back on the lanes", { exact: true }).waitFor();
    await click("close");
    if (await p.locator('[data-do="tab feed"]').count()) await click("tab feed");
    await click("filter");
    await p.getByRole("radio", { name: "Runs" }).check();
    await click("applyFeed");
    await feed.getByText("No matching activities").waitFor();
    await feed.getByRole("button", { name: "Show feed" }).click();
    await feed.locator('[data-post="' + post + '"]').waitFor();
    if (engine === chromium && hub) {
      // Later starts push the original ride onto the second page.
      for (let i = 0; i < 40; i++) {
        const id = i.toString(16).padStart(32, "0");
        sql.prepare("INSERT INTO fx_acts(user_id,id,start,sport,name,type,size,sum,added) VALUES(?,?,?,?,?,?,?,?,?)")
          .run(a, id, Date.now()-3600000, "ride", "Later ride", "fit", 10, "{}", 2);
        sql.prepare("INSERT INTO fs_posts(owner,id,activity,title,caption,scope,plot,made,version) VALUES(?,?,?,?,?,'friends',0,?,1)")
          .run(a, id, id, "Later ride " + i, "", Date.now());
      }
      await click("reloadFeed");
      await click("morePosts");
      const action = feed.locator('[data-do="heart ' + post + '"]');
      await action.evaluate(btn => btn.scrollIntoView({block:"center",behavior:"instant"}));
      await p.waitForTimeout(220);
      assert.equal(await action.getAttribute("aria-pressed"), "true");
      const before = (await action.boundingBox()).y;
      await click("heart " + post);
      assert.equal(await feed.locator("article[data-post]").count(), 41);
      assert.equal(await action.getAttribute("aria-pressed"), "false");
      assert(Math.abs((await action.boundingBox()).y - before) < 2);
      const fresh = "d".repeat(32);
      sql.prepare("INSERT INTO fx_acts(user_id,id,start,sport,name,type,size,sum,added) VALUES(?,?,?,?,?,?,?,?,?)")
        .run(a,fresh,Date.now()-1000,"ride","Sunset", "fit",10,"{}",2);
      await run(a,"post",{activity:fresh,title:"Sunset",scope:"friends",caption:"",plot:false});
      await wake();
      const badge=p.locator('[data-do="newPosts"]');
      await badge.waitFor();
      assert.match(await badge.innerText(),/1 new activity/);
      assert.equal(await feed.locator("article[data-post]").count(),42);
      assert(Math.abs((await action.boundingBox()).y - before) < 2, "Keep the older ride in place");
      await badge.click();
      await badge.waitFor({state:"detached"});
      const shared = (await run(a,"read",{home:true})).posts.find(x=>x.activity===fresh);
      await run(a,"onlyMe",{id:shared.id});
      await wake();
      await feed.locator('[data-post="'+shared.id+'"]').waitFor({state:"detached"});
      assert.equal(await feed.locator("article[data-post]").count(),41);
    }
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
if (!process.env.CHROMIUM_ONLY) {
  await exercise(webkit, false, 320, "dark");
  await exercise(webkit, true, 430, "light");
}
