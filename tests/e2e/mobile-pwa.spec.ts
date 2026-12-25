import { test, expect } from '@playwright/test';

const FORBIDDEN_TECH_TERMS = /\b(Firestore|Firebase|Cloud Run|Supabase|Vercel|Next\.js|Tailwind|IndexedDB)\b/i;

test.describe('Apex Calisthenics Mobile PWA (iPhone 15 Pro 393x852)', () => {
  test('serves valid PWA manifest, health endpoint, and clean viewport metadata', async ({ page, request }) => {
    const health = await request.get('/api/health');
    expect(health.ok()).toBeTruthy();
    expect(await health.json()).toEqual({ ok: true, status: 'ready' });

    const manifestRes = await request.get('/manifest.json');
    expect(manifestRes.ok()).toBeTruthy();
    const manifest = (await manifestRes.json()) as { name?: string; display?: string; icons?: unknown[] };
    expect(manifest.display).toBe('standalone');
    expect((manifest.icons ?? []).length).toBeGreaterThanOrEqual(2);

    await page.goto('/');
    await expect(page.locator('meta[name="viewport"]')).toHaveAttribute('content', /viewport-fit=cover/);
    await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveAttribute('href', /apple-touch-icon\.png/);
    await expect(page.locator('h1')).toHaveCount(1);
    const bodyText = await page.locator('body').innerText();
    expect(bodyText).not.toMatch(FORBIDDEN_TECH_TERMS);
  });

  test('supports check-in, exercise sheet, isometric timer, set validation, rest timer, and theme toggle', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('h1')).toHaveCount(1);

    // Toggle light/sun theme and back
    const themeToggle = page.locator('#today-theme-toggle-btn');
    await expect(themeToggle).toBeVisible();
    await themeToggle.click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await themeToggle.click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

    // Open quick equipment sheet and verify Vacation presets render
    await page.locator('#today-equipment-pill').click();
    const equipSheet = page.locator('#quick-equipment-sheet');
    await expect(equipSheet).toBeVisible();
    await expect(equipSheet.getByText(/Vacances/i).first()).toBeVisible();
    await page.keyboard.press('Escape');
    const closeEquipBtn = equipSheet.locator('button[aria-label="Fermer"]');
    if (await closeEquipBtn.isVisible()) {
      await closeEquipBtn.click();
    }

    // Switch view to Push #1 to test isometric timer modal
    const push1Btn = page.locator('#today-session-choice-push_1_planche_hspu');
    if (await push1Btn.isVisible()) {
      await push1Btn.click();
    }

    // Open an exercise sheet (first exercise in today's session)
    const firstExerciseBtn = page.locator('button[id^="open-exercise-sheet-"]').first();
    await expect(firstExerciseBtn).toBeVisible();
    await firstExerciseBtn.click();
    const sheet = page.locator('#exercise-detail-sheet');
    await expect(sheet).toBeVisible();
    await expect(sheet.getByText(/Rep Clean/i).first()).toBeVisible();
    await page.keyboard.press('Escape');
    const closeSheetBtn = sheet.locator('button[aria-label="Fermer"]');
    if (await closeSheetBtn.isVisible()) {
      await closeSheetBtn.click();
    }

    // Open isometric hold timer modal when available
    const isoBtn = page.locator('button[id^="set-iso-timer-btn-"]').first();
    if (await isoBtn.isVisible()) {
      await isoBtn.click();
      const isoModal = page.locator('#isometric-timer-modal');
      await expect(isoModal).toBeVisible();
      await page.keyboard.press('Escape');
      const closeIsoBtn = isoModal.locator('button[aria-label="Fermer"]');
      if (await closeIsoBtn.isVisible()) {
        await closeIsoBtn.click();
      }
    }

    // Check touch target height >= 48px on bottom nav buttons
    const navButtons = page.locator('#bottom-tab-nav button');
    expect(await navButtons.count()).toBe(4);
    for (let i = 0; i < 4; i++) {
      const box = await navButtons.nth(i).boundingBox();
      expect(box?.height ?? 0).toBeGreaterThanOrEqual(48);
    }

    // Complete first live working set and verify Rest Timer appears
    const completeSetBtn = page.locator('button[id^="set-complete-btn-"]').first();
    if (await completeSetBtn.isVisible()) {
      await completeSetBtn.click();
      await expect(page.locator('#rest-timer-bar')).toBeVisible();
      const skipRest = page.locator('#rest-timer-skip-btn');
      if (await skipRest.isVisible()) {
        await skipRest.click();
      }
    }

    // Verify no horizontal overflow on iPhone 15 Pro width
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    expect(overflow).toBeFalsy();
  });

  test('navigates across all 4 tabs with single h1, Vacation switcher, Bonus #6, plate calculator, and zero tech jargon', async ({ page }) => {
    await page.goto('/');

    // Tab 2: Planning
    await page.locator('#nav-tab-planning').click();
    await expect(page.locator('h1')).toHaveCount(1);
    const planningText = await page.locator('body').innerText();
    expect(planningText).toMatch(/Escalade|Bloc/i);
    expect(planningText).toMatch(/Bonus #6/i);
    expect(planningText).not.toMatch(FORBIDDEN_TECH_TERMS);

    // Check no horizontal overflow on Planning
    expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)).toBeFalsy();

    // Tab 3: Progress & Tools
    await page.locator('#nav-tab-progress').click();
    await expect(page.locator('h1')).toHaveCount(1);
    const progressText = await page.locator('body').innerText();
    expect(progressText).toMatch(/Stretch/i);
    expect(progressText).toMatch(/2,5 kg/i);
    expect(progressText).not.toMatch(FORBIDDEN_TECH_TERMS);

    // Toggle Stretch goals
    const stretchBtn = page.locator('button', { hasText: /Stretch/i }).first();
    await stretchBtn.click();
    await expect(page.locator('body')).toContainText(/90 kg|Straddle/i);

    // Check no horizontal overflow on Progress
    expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)).toBeFalsy();

    // Tab 4: Coach IA & Réglages
    await page.locator('#nav-tab-coach').click();
    await expect(page.locator('h1')).toHaveCount(1);
    const coachText = await page.locator('body').innerText();
    expect(coachText).not.toMatch(FORBIDDEN_TECH_TERMS);

    // Verify Video Analyzer sub-tab exists and renders file input
    const videoTab = page.locator('button', { hasText: /Vidéo/i }).first();
    await videoTab.click();
    await expect(page.locator('input[type="file"]')).toBeAttached();

    // Verify Settings & Vault sub-tab exists
    const settingsTab = page.locator('button', { hasText: /Bilan|Réglages/i }).first();
    await settingsTab.click();
    await expect(page.locator('input[type="password"]')).toBeVisible();

    // Final overflow check on Coach
    expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)).toBeFalsy();
  });

  test('mocked AI coach chat and video analysis endpoints reject unauthenticated calls cleanly', async ({ request }) => {
    const statusRes = await request.get('/api/ai/key-status');
    expect(statusRes.status()).toBe(401);

    const chatRes = await request.post('/api/ai/coach-chat', {
      data: { message: 'test' },
    });
    expect(chatRes.status()).toBe(401);

    const videoRes = await request.post('/api/ai/analyze-video', {
      data: { exerciseId: 'weighted-dip' },
    });
    expect(videoRes.status()).toBe(401);
  });
});
