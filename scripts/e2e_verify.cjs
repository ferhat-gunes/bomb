const path = require("node:path");
const { chromium } = require("playwright");

const TARGET_URL = process.env.TARGET_URL || "http://127.0.0.1:8787";
const ARTIFACT_DIR =
  process.env.PW_ARTIFACT_DIR ||
  "C:\\Users\\Monster\\.gemini\\antigravity\\brain\\a11a2670-c387-4748-9c0b-091603c92296";

async function assertNoOverflow(page, label) {
  const res = await page.evaluate(() => ({
    scrollW: document.documentElement.scrollWidth,
    clientW: document.documentElement.clientWidth,
    scrollH: document.documentElement.scrollHeight,
    clientH: document.documentElement.clientHeight,
  }));
  if (res.scrollW > res.clientW + 1) {
    throw new Error(`[${label}] Horizontal overflow: scrollWidth=${res.scrollW} > clientWidth=${res.clientW}`);
  }
  if (res.scrollH > res.clientH + 1) {
    throw new Error(`[${label}] Vertical overflow: scrollHeight=${res.scrollH} > clientHeight=${res.clientH}`);
  }
}

async function assertFullscreenCanvasDrawn(page, label) {
  await page.waitForTimeout(450);
  const info = await page.evaluate(() => {
    const c = document.querySelector("canvas.stage-canvas");
    if (!c) return { ok: false, reason: "no canvas" };
    const ctx = c.getContext("2d");
    const data = ctx.getImageData(0, 0, Math.min(200, c.width), Math.min(200, c.height)).data;
    let sum = 0;
    for (let i = 0; i < data.length; i += 16) sum += data[i] + data[i + 1] + data[i + 2];
    return { ok: sum > 0, clientH: c.clientHeight, winH: window.innerHeight };
  });
  if (!info.ok) throw new Error(`[${label}] Canvas empty: ${info.reason}`);
  if (info.clientH < info.winH - 4) {
    throw new Error(`[${label}] Canvas not fullscreen: clientH=${info.clientH} < winH=${info.winH}`);
  }
}

(async () => {
  const browser = await chromium.launch({ headless: true });
  const errors = [];

  try {
    // 1. DESKTOP (1440x900)
    const ctxDesk = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const pDesk = await ctxDesk.newPage();
    pDesk.on("pageerror", (e) => errors.push(`desktop pageerror: ${e.message}`));

    await pDesk.goto(TARGET_URL);
    await pDesk.getByPlaceholder("İsim yaz...").waitFor({ timeout: 25000 });
    await assertNoOverflow(pDesk, "desktop-username");
    await pDesk.getByPlaceholder("İsim yaz...").fill("HostAlpha");
    await pDesk.getByRole("button", { name: "GİR" }).click();
    await pDesk.getByRole("button", { name: "BOTA KARŞI" }).waitFor();
    await pDesk.getByRole("button", { name: "ONLINE" }).waitFor();

    await pDesk.waitForFunction(() => {
      const logo = document.querySelector("img.hero-logo");
      return Boolean(logo && logo.complete && logo.naturalWidth > 0);
    }, { timeout: 15000 });
    const homeCheck = await pDesk.evaluate(() => ({
      logoLoaded: Boolean(document.querySelector("img.hero-logo")?.naturalWidth),
      hasParade: Boolean(document.querySelector(".parade-strip")),
    }));
    if (!homeCheck.logoLoaded || homeCheck.hasParade) {
      throw new Error(`Home logo/parade check failed: ${JSON.stringify(homeCheck)}`);
    }

    await pDesk.reload();
    await pDesk.getByText("HostAlpha").waitFor({ timeout: 35000 });
    await assertNoOverflow(pDesk, "desktop-home");
    await pDesk.screenshot({ path: path.join(ARTIFACT_DIR, "e2e_desktop_home.png") });

    const manifest = await pDesk.evaluate(async () => (await fetch("/manifest.json")).json());
    if (manifest.name !== "BOMB" || manifest.display !== "standalone" || manifest.icons.length < 3) {
      throw new Error(`Invalid PWA manifest: ${JSON.stringify(manifest)}`);
    }

    // Step 1: Hero Carousel (box-free huge hero + bottom icon/star dock)
    await pDesk.getByRole("button", { name: "BOTA KARŞI" }).click();
    await pDesk.getByText("1/2 KAHRAMAN SEÇ").waitFor();
    await assertNoOverflow(pDesk, "desktop-hero");
    const heroStats = await pDesk.evaluate(() => {
      const c = document.querySelector(".hero-pedestal canvas");
      const showcase = document.querySelector(".hero-showcase");
      const dock = document.querySelector(".hero-stats-dock");
      const pipBoxes = document.querySelectorAll(".hero-stats-dock .pip-box").length;
      const starPips = document.querySelectorAll(".hero-stats-dock .star-pip").length;
      return {
        w: c ? c.getBoundingClientRect().width : 0,
        bg: showcase ? getComputedStyle(showcase).backgroundColor : "",
        hasDock: Boolean(dock),
        pipBoxes,
        starPips,
      };
    });
    if (heroStats.w < 290 || !heroStats.hasDock || heroStats.pipBoxes < 12 || heroStats.starPips !== 0) {
      throw new Error(`Desktop hero check failed: ${JSON.stringify(heroStats)}`);
    }
    await pDesk.getByRole("button", { name: "Sonraki Kahraman" }).click();
    await pDesk.getByRole("button", { name: "Sonraki Kahraman" }).click();
    await pDesk.getByText("TERRA").waitFor();
    await pDesk.getByText(/Doğa Direnci/i).waitFor();
    await pDesk.waitForTimeout(150);
    await pDesk.screenshot({ path: path.join(ARTIFACT_DIR, "e2e_desktop_hero.png") });

    // Step 2: Live Map Preview Carousel
    await pDesk.getByRole("button", { name: /DEVAM/i }).click();
    await pDesk.getByText("2/2 ARENA & BOTLAR").waitFor();
    await assertNoOverflow(pDesk, "desktop-map");
    const mapPreviewOk = await pDesk.evaluate(() => {
      const c = document.querySelector("canvas.map-preview-canvas");
      if (!c) return false;
      const ctx = c.getContext("2d");
      const data = ctx.getImageData(0, 0, Math.min(80, c.width), Math.min(80, c.height)).data;
      let sum = 0;
      for (let i = 0; i < data.length; i += 8) sum += data[i] + data[i + 1] + data[i + 2];
      return sum > 0;
    });
    if (!mapPreviewOk) {
      throw new Error("Live MapPreviewCanvas did not render pixels");
    }
    await pDesk.getByRole("button", { name: "Sonraki Harita" }).click();
    await pDesk.screenshot({ path: path.join(ARTIFACT_DIR, "e2e_desktop_map.png") });

    await pDesk.getByRole("button", { name: "BAŞLA!" }).click();
    await pDesk.locator("canvas.stage-canvas").waitFor();
    await assertFullscreenCanvasDrawn(pDesk, "desktop-bot-game");
    await pDesk.waitForTimeout(3200);
    await pDesk.locator("canvas.stage-canvas").dblclick({ position: { x: 400, y: 400 } });
    await pDesk.keyboard.press("ArrowRight");
    await pDesk.waitForTimeout(450);
    await pDesk.screenshot({ path: path.join(ARTIFACT_DIR, "e2e_desktop_game.png") });
    await ctxDesk.close();
    console.log("PASS: Check 1 (Desktop 1440x900 + Zero Scroll + 2-Step Carousel + Fullscreen Game + PWA)");

    // 2. MOBILE (390x844)
    const ctxMob = await browser.newContext({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
    });
    const pMob = await ctxMob.newPage();
    pMob.on("pageerror", (e) => errors.push(`mobile pageerror: ${e.message}`));

    await pMob.goto(TARGET_URL);
    await pMob.getByPlaceholder("İsim yaz...").waitFor({ timeout: 20000 });
    await pMob.getByPlaceholder("İsim yaz...").fill("MobilTest");
    await pMob.getByRole("button", { name: "GİR" }).click();
    await pMob.getByRole("button", { name: "BOTA KARŞI" }).waitFor();
    await assertNoOverflow(pMob, "mobile-home");
    await pMob.screenshot({ path: path.join(ARTIFACT_DIR, "e2e_mobile_home.png") });

    await pMob.getByRole("button", { name: "BOTA KARŞI" }).click();
    await pMob.getByText("1/2 KAHRAMAN SEÇ").waitFor();
    await assertNoOverflow(pMob, "mobile-hero");
    const mobHeroCanvasW = await pMob.locator(".hero-pedestal canvas").evaluate((c) => c.getBoundingClientRect().width);
    if (mobHeroCanvasW < 235) {
      throw new Error(`Expected larger mobile hero preview (>=235px), got ${mobHeroCanvasW}px`);
    }
    await pMob.getByRole("button", { name: "Sonraki Kahraman" }).click();
    await pMob.waitForTimeout(150);
    await pMob.screenshot({ path: path.join(ARTIFACT_DIR, "e2e_mobile_hero.png") });

    await pMob.getByRole("button", { name: /DEVAM/i }).click();
    await pMob.getByText("2/2 ARENA & BOTLAR").waitFor();
    await assertNoOverflow(pMob, "mobile-map");
    await pMob.getByRole("button", { name: "BAŞLA!" }).click();

    await pMob.locator("canvas.stage-canvas").waitFor();
    const dpadCount = await pMob.locator('[data-dpad="true"]').count();
    if (dpadCount !== 0) {
      throw new Error(`Expected D-Pad arrows to be removed, found ${dpadCount}`);
    }
    await pMob.locator('[data-bomb-btn="true"]').waitFor({ state: "visible" });
    const bombBtnLeft = await pMob.locator('[data-bomb-btn="true"]').evaluate((el) => el.getBoundingClientRect().left);
    if (bombBtnLeft >= 100) {
      throw new Error(`Expected bomb button on left side (<100px), got left=${bombBtnLeft}px`);
    }
    const hudBtnCheck = await pMob.evaluate(() => {
      const btns = Array.from(document.querySelectorAll(".hud-icon-btn"));
      const minW = Math.min(...btns.map((b) => b.getBoundingClientRect().width));
      const minH = Math.min(...btns.map((b) => b.getBoundingClientRect().height));
      const tl = document.querySelector(".hud-corner-tl")?.getBoundingClientRect();
      const tr = document.querySelector(".hud-corner-tr")?.getBoundingClientRect();
      const overlap = Boolean(tl && tr && tl.right > tr.left + 2 && tl.top < tr.bottom);
      return { count: btns.length, minW, minH, overlap };
    });
    if (hudBtnCheck.count < 3 || hudBtnCheck.minW < 44 || hudBtnCheck.minH < 44 || hudBtnCheck.overlap) {
      throw new Error(`Mobile HUD icon button check failed: ${JSON.stringify(hudBtnCheck)}`);
    }
    await assertNoOverflow(pMob, "mobile-game");
    await assertFullscreenCanvasDrawn(pMob, "mobile-bot-game");
    await pMob.locator('[data-bomb-btn="true"]').tap();
    await pMob.waitForTimeout(300);
    await pMob.screenshot({ path: path.join(ARTIFACT_DIR, "e2e_mobile_game.png") });
    await ctxMob.close();
    console.log("PASS: Check 2 (Mobile 390x844 + Zero Scroll + Large Hero + No Arrows + Bomb Button)");

    // 3. 2-PLAYER ONLINE LOBBY + ZERO GHOST LOBBY CLEANUP
    const ctxHost = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const ctxGuest = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const pHost = await ctxHost.newPage();
    const pGuest = await ctxGuest.newPage();
    pHost.on("pageerror", (e) => errors.push(`host pageerror: ${e.message}`));
    pGuest.on("pageerror", (e) => errors.push(`guest pageerror: ${e.message}`));

    await Promise.all([pHost.goto(TARGET_URL), pGuest.goto(TARGET_URL)]);

    await pHost.getByPlaceholder("İsim yaz...").waitFor({ timeout: 20000 });
    await pHost.getByPlaceholder("İsim yaz...").fill("HostAlpha");
    await pHost.getByRole("button", { name: "GİR" }).click();
    await pHost.getByRole("button", { name: "ONLINE" }).click();
    await assertNoOverflow(pHost, "online-list");
    await pHost.getByRole("button", { name: /\+ LOBİ KUR|\+ YENİ LOBİ KUR/i }).first().click();
    await pHost.getByText(/1\/4 OYUNCU/).waitFor({ timeout: 10000 });
    await assertNoOverflow(pHost, "online-room-hero");
    await pHost.screenshot({ path: path.join(ARTIFACT_DIR, "e2e_online_room.png") });

    await pGuest.getByPlaceholder("İsim yaz...").waitFor({ timeout: 30000 });
    await pGuest.getByPlaceholder("İsim yaz...").fill("GuestBeta");
    await pGuest.getByRole("button", { name: "GİR" }).click();
    await pGuest.getByRole("button", { name: "ONLINE" }).click();
    await pGuest.getByText("HostAlpha").first().waitFor({ timeout: 10000 });
    await pGuest.getByRole("button", { name: "KATIL" }).first().click();

    await Promise.all([
      pHost.getByText(/2\/4 OYUNCU/).waitFor({ timeout: 10000 }),
      pGuest.getByText(/2\/4 OYUNCU/).waitFor({ timeout: 10000 }),
    ]);

    await pGuest.getByRole("button", { name: "Sonraki Kahraman" }).click();
    await pGuest.getByRole("button", { name: "HAZIRIM!" }).click();
    await pHost.getByText("HAZIR", { exact: true }).waitFor({ timeout: 10000 });

    await pHost.getByRole("button", { name: "ARENA" }).click();
    await assertNoOverflow(pHost, "online-room-arena");
    await pHost.locator("canvas.map-preview-canvas").waitFor({ state: "visible" });
    await pHost.getByRole("button", { name: "Sonraki Harita" }).click();
    await pHost.getByRole("button", { name: "OYUNU BAŞLAT!" }).click();

    await Promise.all([
      pHost.locator("canvas.stage-canvas").waitFor({ timeout: 10000 }),
      pGuest.locator("canvas.stage-canvas").waitFor({ timeout: 10000 }),
    ]);
    await Promise.all([
      assertFullscreenCanvasDrawn(pHost, "online-host"),
      assertFullscreenCanvasDrawn(pGuest, "online-guest"),
    ]);
    await pHost.screenshot({ path: path.join(ARTIFACT_DIR, "e2e_online_host.png") });

    // Clean exit -> verify our test room was removed (no ghost lobby)
    await Promise.all([
      pHost.locator('button[title="Çıkış"]').click(),
      pGuest.locator('button[title="Çıkış"]').click(),
    ]);
    await pHost.waitForTimeout(800);
    const roomsAfter = await pHost.evaluate(async () => (await fetch("/api/rooms")).json());
    if (!Array.isArray(roomsAfter.rooms) || roomsAfter.rooms.some((r) => r.hostName === "HostAlpha")) {
      throw new Error(`Ghost lobby remained after exit: ${JSON.stringify(roomsAfter)}`);
    }

    await ctxHost.close();
    await ctxGuest.close();
    console.log("PASS: Check 3 (2-Browser Online Lobby + Clean Exit + Zero Ghost Lobbies)");

    if (errors.length > 0) {
      throw new Error(`Console/page errors detected:\n${errors.join("\n")}`);
    }
    console.log("ALL E2E CHECKS PASSED!");
  } finally {
    await browser.close();
  }
})();
