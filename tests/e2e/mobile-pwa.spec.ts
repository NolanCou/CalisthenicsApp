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

  test('supports live HUD, Express 35m, dynamic week override, add exercise, sheet, isometric & rest timers', async ({ page }) => {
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
    await equipSheet.locator('button[aria-label="Fermer"]').click();

    // Switch session to Pull & MU to verify dynamic override banner & adapt-week CTA
    await page.locator('#today-session-choice-pull_force_mu').click();
    const overrideBanner = page.locator('#today-override-banner');
    if (await overrideBanner.isVisible()) {
      await expect(page.locator('#today-adapt-week-btn')).toBeVisible();
    }

    // Verify Live HUD and Express 35m toggle
    const liveHud = page.locator('#today-live-hud');
    await expect(liveHud).toBeVisible();
    const expressBtn = page.locator('#today-express-toggle-btn');
    await expect(expressBtn).toBeVisible();
    await expressBtn.click();
    await expect(expressBtn).toHaveAttribute('aria-pressed', 'true');
    await expressBtn.click();

    // Switch view to Push #1 to test exercise sheet and isometric timer modal
    await page.locator('#today-session-choice-push_1_planche_hspu').click();
    const firstExerciseBtn = page.locator('button[id^="open-exercise-sheet-"]').first();
    await expect(firstExerciseBtn).toBeVisible();
    await firstExerciseBtn.click();
    const sheet = page.locator('#exercise-detail-sheet');
    await expect(sheet).toBeVisible();
    await expect(sheet.getByText(/Rep Clean/i).first()).toBeVisible();
    await expect(sheet.locator('#exercise-sheet-remove-today-btn')).toBeVisible();
    await sheet.locator('button[aria-label="Fermer"]').click();

    // Open isometric hold timer modal when available
    const isoBtn = page.locator('button[id^="set-iso-timer-btn-"]').first();
    if (await isoBtn.isVisible()) {
      await isoBtn.click();
      const isoModal = page.locator('#isometric-timer-modal');
      await expect(isoModal).toBeVisible();
      await isoModal.locator('button[aria-label="Fermer"]').click();
    }

    // Verify bottom nav touch target height >= 48px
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
      await page.locator('#rest-timer-skip-btn').click();
    }

    // Verify "+ Ajouter un exercice libre" sheet opens and closes
    await page.locator('#today-add-exercise-btn').click();
    await expect(page.locator('#add-exercise-sheet')).toBeVisible();
    await page.locator('#add-exercise-sheet button[aria-label="Fermer"]').click();

    // Verify no horizontal overflow on iPhone 15 Pro width
    expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)).toBeFalsy();
  });

  test('navigates across all 4 tabs and Progress sub-tabs (Stats & Fun, Perfs, Forme & Vidéos, Outils)', async ({ page }) => {
    await page.goto('/');

    // Tab 2: Planning
    await page.locator('#nav-tab-planning').click();
    await expect(page.locator('h1')).toHaveCount(1);
    const planningText = await page.locator('body').innerText();
    expect(planningText).toMatch(/Escalade|Bloc/i);
    expect(planningText).toMatch(/Bonus #6/i);
    expect(planningText).not.toMatch(FORBIDDEN_TECH_TERMS);
    expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)).toBeFalsy();

    // Tab 3: Progress — default Stats & Fun sub-tab
    await page.locator('#nav-tab-progress').click();
    await expect(page.locator('h1')).toHaveCount(1);
    const statsText = await page.locator('body').innerText();
    expect(statsText).toMatch(/Équivalents fun|Jalons|Heures totales/i);
    expect(statsText).not.toMatch(FORBIDDEN_TECH_TERMS);

    // Sub-tab: Perfs + Stretch toggle
    await page.locator('#progress-subtab-perfs').click();
    await expect(page.locator('body')).toContainText(/Stretch/i);
    const stretchBtn = page.locator('button', { hasText: /Stretch/i }).first();
    await stretchBtn.click();
    await expect(page.locator('body')).toContainText(/90 kg|Straddle/i);

    // Sub-tab: Forme & Vidéos comparator lab
    await page.locator('#progress-subtab-form').click();
    await expect(page.locator('#form-quick-capture-input')).toBeAttached();
    expect(await page.locator('body').innerText()).not.toMatch(FORBIDDEN_TECH_TERMS);

    // Sub-tab: Outils (plate calculator)
    await page.locator('#progress-subtab-tools').click();
    await expect(page.locator('body')).toContainText(/2,5 kg/i);
    expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)).toBeFalsy();

    // Tab 4: Coach IA & Réglages
    await page.locator('#nav-tab-coach').click();
    await expect(page.locator('h1')).toHaveCount(1);
    expect(await page.locator('body').innerText()).not.toMatch(FORBIDDEN_TECH_TERMS);

    // Video sub-tab renders file input and jump-to-form-lab button
    await page.locator('button', { hasText: /Vidéo/i }).first().click();
    await expect(page.locator('input[type="file"]')).toBeAttached();
    await expect(page.locator('#video-open-form-lab-btn')).toBeVisible();

    // Settings & Vault sub-tab renders key vault password input
    await page.locator('button', { hasText: /Bilan|Réglages/i }).first().click();
    await expect(page.locator('input[type="password"]')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)).toBeFalsy();
  });

  test('all AI API endpoints reject unauthenticated calls cleanly', async ({ request }) => {
    expect((await request.get('/api/ai/key-status')).status()).toBe(401);
    expect((await request.post('/api/ai/coach-chat', { data: { message: 'test' } })).status()).toBe(401);
    expect((await request.post('/api/ai/analyze-video', { data: { exerciseId: 'weighted-dip' } })).status()).toBe(401);
    expect((await request.post('/api/ai/compare-form', { data: { exerciseId: 'weighted-dip' } })).status()).toBe(401);
  });
});
