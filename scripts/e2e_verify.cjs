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
    await pDesk.getByText("BOTA KARŞI").waitFor();

    await pDesk.reload();
    await pDesk.getByText("HostAlpha").waitFor({ timeout: 20000 });
    await assertNoOverflow(pDesk, "desktop-home");
    await pDesk.screenshot({ path: path.join(ARTIFACT_DIR, "e2e_desktop_home.png") });

    const manifest = await pDesk.evaluate(async () => (await fetch("/manifest.json")).json());
    if (manifest.name !== "BOMB" || manifest.display !== "standalone" || manifest.icons.length < 3) {
      throw new Error(`Invalid PWA manifest: ${JSON.stringify(manifest)}`);
    }

    await pDesk.getByRole("button", { name: /OYNA/i }).click();
    await pDesk.getByRole("button", { name: "BAŞLA!" }).waitFor();
    await assertNoOverflow(pDesk, "desktop-bot-setup");
    await pDesk.getByRole("button", { name: "BAŞLA!" }).click();
    await pDesk.locator("canvas.stage-canvas").waitFor();
    await assertFullscreenCanvasDrawn(pDesk, "desktop-bot-game");
    // Wait for 3s countdown, then double-click canvas to drop bomb + move
    await pDesk.waitForTimeout(3200);
    await pDesk.locator("canvas.stage-canvas").dblclick({ position: { x: 400, y: 400 } });
    await pDesk.keyboard.press("ArrowRight");
    await pDesk.waitForTimeout(450);
    await pDesk.screenshot({ path: path.join(ARTIFACT_DIR, "e2e_desktop_game.png") });
    await ctxDesk.close();
    console.log("PASS: Check 1 (Desktop 1440x900 + Fullscreen Close-Up + Double-Click Bomb + PWA)");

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
    await pMob.getByText("BOTA KARŞI").waitFor();
    await assertNoOverflow(pMob, "mobile-home");
    await pMob.screenshot({ path: path.join(ARTIFACT_DIR, "e2e_mobile_home.png") });

    await pMob.getByRole("button", { name: /OYNA/i }).click();
    await pMob.getByText("Volkanik Laboratuvar").click();
    await pMob.getByRole("button", { name: "BAŞLA!" }).click();
    await pMob.locator("canvas.stage-canvas").waitFor();
    await pMob.locator('[data-bomb-btn="true"]').waitFor({ state: "visible" });
    await assertNoOverflow(pMob, "mobile-game");
    await assertFullscreenCanvasDrawn(pMob, "mobile-bot-game");
    await pMob.locator('[data-bomb-btn="true"]').tap();
    await pMob.waitForTimeout(300);
    await pMob.screenshot({ path: path.join(ARTIFACT_DIR, "e2e_mobile_game.png") });
    await ctxMob.close();
    console.log("PASS: Check 2 (Mobile 390x844 + Pixel Bomb Button + Close-Up Camera)");

    // 3. 2-PLAYER ONLINE LOBBY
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
    await pHost.getByRole("button", { name: /LOBİLER/i }).click();
    await pHost.getByRole("button", { name: /\+ LOBİ KUR/i }).click();
    await pHost.getByText("1/4 OYUNCU").waitFor({ timeout: 10000 });

    await pGuest.getByPlaceholder("İsim yaz...").waitFor({ timeout: 20000 });
    await pGuest.getByPlaceholder("İsim yaz...").fill("GuestBeta");
    await pGuest.getByRole("button", { name: "GİR" }).click();
    await pGuest.getByRole("button", { name: /LOBİLER/i }).click();
    await pGuest.getByText("HostAlpha").first().waitFor({ timeout: 10000 });
    await pGuest.getByRole("button", { name: "Katıl" }).first().click();

    await Promise.all([
      pHost.getByText("2/4 OYUNCU").waitFor({ timeout: 10000 }),
      pGuest.getByText("2/4 OYUNCU").waitFor({ timeout: 10000 }),
    ]);

    await pGuest.getByRole("button", { name: /Frost/i }).click();
    await pGuest.getByRole("button", { name: /HAZIR OL/i }).click();
    await pHost.getByText("Hazır ✓").waitFor({ timeout: 10000 });

    await pHost.getByRole("button", { name: /Orta Çağ Kalesi/i }).click();
    await pHost.getByRole("button", { name: "BAŞLA!" }).click();

    await Promise.all([
      pHost.locator("canvas.stage-canvas").waitFor({ timeout: 10000 }),
      pGuest.locator("canvas.stage-canvas").waitFor({ timeout: 10000 }),
    ]);
    await Promise.all([
      assertFullscreenCanvasDrawn(pHost, "online-host"),
      assertFullscreenCanvasDrawn(pGuest, "online-guest"),
    ]);
    await pHost.screenshot({ path: path.join(ARTIFACT_DIR, "e2e_online_host.png") });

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
