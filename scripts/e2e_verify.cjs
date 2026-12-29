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
  }));
  if (res.scrollW > res.clientW + 1) {
    throw new Error(`[${label}] Horizontal overflow: scrollWidth=${res.scrollW} > clientWidth=${res.clientW}`);
  }
}

async function assertCanvasDrawn(page, label) {
  await page.waitForTimeout(450);
  const nonZero = await page.evaluate(() => {
    const c = document.querySelector("canvas.stage-canvas");
    if (!c) return 0;
    const ctx = c.getContext("2d");
    const data = ctx.getImageData(0, 0, Math.min(200, c.width), Math.min(200, c.height)).data;
    let sum = 0;
    for (let i = 0; i < data.length; i += 16) sum += data[i] + data[i + 1] + data[i + 2];
    return sum;
  });
  if (nonZero <= 0) {
    throw new Error(`[${label}] Canvas appears empty!`);
  }
}

(async () => {
  const browser = await chromium.launch({ headless: true });
  const errors = [];

  try {
    // ------------------------------------------------------------------------
    // 1. DESKTOP (1440x900): Username persistence + Bot Mode + Canvas + PWA
    // ------------------------------------------------------------------------
    const ctxDesk = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const pDesk = await ctxDesk.newPage();
    pDesk.on("pageerror", (e) => errors.push(`desktop pageerror: ${e.message}`));

    await pDesk.goto(TARGET_URL);
    await pDesk.getByPlaceholder("Örn: AtesKral").waitFor({ timeout: 25000 });
    await assertNoOverflow(pDesk, "desktop-username");
    await pDesk.getByPlaceholder("Örn: AtesKral").fill("HostAlpha");
    await pDesk.getByRole("button", { name: "Devam Et" }).click();
    await pDesk.getByText("Bota Karşı Oyna").waitFor();

    // Reload to verify localStorage persistence
    await pDesk.reload();
    await pDesk.getByText("HostAlpha").waitFor({ timeout: 20000 });
    await assertNoOverflow(pDesk, "desktop-home");
    await pDesk.screenshot({ path: path.join(ARTIFACT_DIR, "e2e_desktop_home.png") });

    // Check PWA manifest & SW
    const manifest = await pDesk.evaluate(async () => {
      const r = await fetch("/manifest.json");
      return r.json();
    });
    if (manifest.name !== "BOMB" || manifest.display !== "standalone" || manifest.icons.length < 3) {
      throw new Error(`Invalid PWA manifest: ${JSON.stringify(manifest)}`);
    }

    // Enter Bot Setup & start match
    await pDesk.getByRole("button", { name: /Hemen Başla/i }).click();
    await pDesk.getByText("Bota Karşı Maç Kur").waitFor();
    await assertNoOverflow(pDesk, "desktop-bot-setup");
    await pDesk.getByRole("button", { name: "Maçı Başlat!" }).click();
    await pDesk.locator("canvas.stage-canvas").waitFor();
    await assertCanvasDrawn(pDesk, "desktop-bot-game");
    await pDesk.keyboard.press("ArrowRight");
    await pDesk.keyboard.press("Space");
    await pDesk.waitForTimeout(350);
    await pDesk.screenshot({ path: path.join(ARTIFACT_DIR, "e2e_desktop_game.png") });
    await ctxDesk.close();
    console.log("PASS: Check 1 (Desktop 1440x900 + Bot Mode + PWA Manifest)");

    // ------------------------------------------------------------------------
    // 2. MOBILE (390x844): Zero overflow + Touch Bomb Button + Large Map Camera
    // ------------------------------------------------------------------------
    const ctxMob = await browser.newContext({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
    });
    const pMob = await ctxMob.newPage();
    pMob.on("pageerror", (e) => errors.push(`mobile pageerror: ${e.message}`));

    await pMob.goto(TARGET_URL);
    await pMob.getByPlaceholder("Örn: AtesKral").waitFor({ timeout: 20000 });
    await pMob.getByPlaceholder("Örn: AtesKral").fill("MobilTest");
    await pMob.getByRole("button", { name: "Devam Et" }).click();
    await pMob.getByText("Bota Karşı Oyna").waitFor();
    await assertNoOverflow(pMob, "mobile-home");
    await pMob.screenshot({ path: path.join(ARTIFACT_DIR, "e2e_mobile_home.png") });

    await pMob.getByRole("button", { name: /Hemen Başla/i }).click();
    await pMob.getByText("Volkanik Laboratuvar").click();
    await pMob.getByRole("button", { name: "Maçı Başlat!" }).click();
    await pMob.locator("canvas.stage-canvas").waitFor();
    await pMob.locator('[data-bomb-btn="true"]').waitFor({ state: "visible" });
    await assertNoOverflow(pMob, "mobile-game");
    await assertCanvasDrawn(pMob, "mobile-bot-game");
    await pMob.locator('[data-bomb-btn="true"]').tap();
    await pMob.waitForTimeout(300);
    await pMob.screenshot({ path: path.join(ARTIFACT_DIR, "e2e_mobile_game.png") });
    await ctxMob.close();
    console.log("PASS: Check 2 (Mobile 390x844 + Touch Bomb + Volcanic Camera)");

    // ------------------------------------------------------------------------
    // 3. 2-PLAYER ONLINE LOBBY: Create -> Live List -> Join -> Ready -> Sync Start
    // ------------------------------------------------------------------------
    const ctxHost = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const ctxGuest = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const pHost = await ctxHost.newPage();
    const pGuest = await ctxGuest.newPage();
    pHost.on("pageerror", (e) => errors.push(`host pageerror: ${e.message}`));
    pGuest.on("pageerror", (e) => errors.push(`guest pageerror: ${e.message}`));

    await Promise.all([pHost.goto(TARGET_URL), pGuest.goto(TARGET_URL)]);

    // Host login & create lobby
    await pHost.getByPlaceholder("Örn: AtesKral").waitFor({ timeout: 20000 });
    await pHost.getByPlaceholder("Örn: AtesKral").fill("HostAlpha");
    await pHost.getByRole("button", { name: "Devam Et" }).click();
    await pHost.getByRole("button", { name: /Lobileri Gör/i }).click();
    await pHost.getByRole("button", { name: /\+ Lobi Oluştur/i }).click();
    await pHost.getByText("1/4 Oyuncu").waitFor({ timeout: 10000 });

    // Guest login & sees HostAlpha live in lobby list & joins
    await pGuest.getByPlaceholder("Örn: AtesKral").waitFor({ timeout: 20000 });
    await pGuest.getByPlaceholder("Örn: AtesKral").fill("GuestBeta");
    await pGuest.getByRole("button", { name: "Devam Et" }).click();
    await pGuest.getByRole("button", { name: /Lobileri Gör/i }).click();
    await pGuest.getByText("HostAlpha").waitFor({ timeout: 10000 });
    await pGuest.getByRole("button", { name: "Katıl" }).first().click();

    // Both see 2/4 Oyuncu & each other
    await Promise.all([
      pHost.getByText("2/4 Oyuncu").waitFor({ timeout: 10000 }),
      pGuest.getByText("2/4 Oyuncu").waitFor({ timeout: 10000 }),
      pHost.getByText("GuestBeta").waitFor({ timeout: 10000 }),
      pGuest.getByText("HostAlpha").waitFor({ timeout: 10000 }),
    ]);

    // Guest picks Frost and clicks Ready
    await pGuest.getByRole("button", { name: /Frost/i }).click();
    await pGuest.getByRole("button", { name: /Hazır Ol!/i }).click();
    await pHost.getByText("Hazır ✓").waitFor({ timeout: 10000 });

    // Host picks Orta Çağ Kalesi & starts match
    await pHost.getByRole("button", { name: /Orta Çağ Kalesi/i }).click();
    await pHost.getByRole("button", { name: "Oyunu Başlat!" }).click();

    // Both transition synchronously to canvas stage!
    await Promise.all([
      pHost.locator("canvas.stage-canvas").waitFor({ timeout: 10000 }),
      pGuest.locator("canvas.stage-canvas").waitFor({ timeout: 10000 }),
    ]);
    await Promise.all([
      assertCanvasDrawn(pHost, "online-host"),
      assertCanvasDrawn(pGuest, "online-guest"),
    ]);
    await pHost.screenshot({ path: path.join(ARTIFACT_DIR, "e2e_online_host.png") });
    await pGuest.screenshot({ path: path.join(ARTIFACT_DIR, "e2e_online_guest.png") });

    await ctxHost.close();
    await ctxGuest.close();
    console.log("PASS: Check 3 (2-Browser Online Lobby Create -> Join -> Ready -> Sync Start)");

    if (errors.length > 0) {
      throw new Error(`Console/page errors detected:\n${errors.join("\n")}`);
    }
    console.log("ALL E2E CHECKS PASSED!");
  } finally {
    await browser.close();
  }
})();
