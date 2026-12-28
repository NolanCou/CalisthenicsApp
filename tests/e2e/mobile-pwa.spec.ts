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
    expect(await page.locator('body').innerText()).not.toMatch(FORBIDDEN_TECH_TERMS);
  });

  test('guided Entraînement flow: lobby -> launch -> 1-exercise stepper -> SVG guide -> swap -> timers -> summary ratings', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('h1')).toHaveText(/Entraînement/i);

    // Toggle sun-light theme and back
    const themeToggle = page.locator('#workout-theme-toggle-btn');
    await themeToggle.click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await themeToggle.click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

    // Open equipment sheet and check Vacation presets
    await page.locator('#workout-equipment-pill').click();
    const equipSheet = page.locator('#quick-equipment-sheet');
    await expect(equipSheet).toBeVisible();
    await expect(equipSheet.getByText(/Vacances/i).first()).toBeVisible();
    await equipSheet.locator('button[aria-label="Fermer"]').click();

    // Switch session in lobby to Push #1 and verify dynamic override / Express toggle
    await page.locator('#workout-template-choice-tpl-push-1').click();
    const expressBtn = page.locator('#workout-express-toggle-btn');
    await expect(expressBtn).toBeVisible();
    await expressBtn.click();
    await expect(expressBtn).toHaveAttribute('aria-pressed', 'true');
    await expressBtn.click();

    // Verify grouped warmup zone card is visible in lobby preview
    await expect(page.locator('#preview-warmup-zone-card')).toBeVisible();

    // Launch guided active mode (starts directly on main exercise with grouped warmup banner)
    await page.locator('#workout-start-btn').click();
    await expect(page.locator('#workout-active-hud')).toBeVisible();
    await expect(page.locator('#active-warmup-zone-card')).toBeVisible();
    await expect(page.locator('#workout-exercise-stepper')).toBeVisible();
    await expect(page.locator('#workout-active-exercise-card')).toBeVisible();

    // Open interactive Guide & Schéma sheet and verify SVG diagram + Rep Clean checklist
    await page.locator('#open-exercise-guide-btn').click();
    const sheet = page.locator('#exercise-detail-sheet');
    await expect(sheet).toBeVisible();
    await expect(sheet.locator('svg[role="img"]')).toBeVisible();
    await expect(sheet.getByText(/Rep Clean/i).first()).toBeVisible();

    // Switch to Vidéos & Options tab inside sheet and confirm demo link + unified focus pool toggle (no Pin/Exclude duplicates)
    await sheet.locator('#exercise-sheet-tab-actions').click();
    await expect(sheet.locator('#exercise-sheet-demo-link')).toBeVisible();
    await expect(sheet.locator('#exercise-sheet-active-pool-btn')).toBeVisible();
    await expect(sheet.locator('#exercise-sheet-pin-btn')).toHaveCount(0);
    await expect(sheet.locator('#exercise-sheet-exclude-btn')).toHaveCount(0);
    await expect(sheet.locator('#exercise-sheet-remove-today-btn')).toBeVisible();
    await sheet.locator('button[aria-label="Fermer"]').click();

    // Complete first working set and verify Rest Timer appears
    const completeSetBtn = page.locator('button[id^="set-complete-btn-"]').first();
    await expect(completeSetBtn).toBeVisible();
    await completeSetBtn.click();
    await expect(page.locator('#rest-timer-bar')).toBeVisible();
    await page.locator('#rest-timer-skip-btn').click();

    // Test 1-tap bulk toggle for active exercise working sets
    const bulkToggleBtn = page.locator('#workout-toggle-all-sets-btn');
    await expect(bulkToggleBtn).toBeVisible();
    await bulkToggleBtn.click();
    await expect(bulkToggleBtn).toHaveAttribute('aria-pressed', 'true');
    await bulkToggleBtn.click();
    await expect(bulkToggleBtn).toHaveAttribute('aria-pressed', 'false');

    // Advance to next exercise in stepper
    await page.locator('#workout-next-ex-btn').click();

    // Add free exercise sheet opens cleanly
    await page.locator('#workout-add-exercise-btn').click();
    await expect(page.locator('#add-exercise-sheet')).toBeVisible();
    await page.locator('#add-exercise-sheet button[aria-label="Fermer"]').click();

    // Open Summary view & check duration input + AI dictate button + difficulty feedback (no redundant per-exercise ratings)
    await page.locator('#workout-finish-trigger-btn').click();
    await expect(page.locator('#workout-summary-view')).toBeVisible();
    await expect(page.locator('#summary-ai-dictate-btn')).toBeVisible();
    await expect(page.locator('#session-duration-input')).toBeVisible();
    await expect(page.locator('#session-feedback-calibrated')).toBeVisible();
    await expect(page.locator('#summary-exercise-ratings')).toHaveCount(0);
    await expect(page.locator('#session-complete-btn')).toBeVisible();

    // Verify no horizontal overflow on iPhone 15 Pro width
    expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)).toBeFalsy();
  });

  test('navigates across Setup, Progrès (4 sub-tabs), and Coach IA with zero overflow or jargon', async ({ page }) => {
    await page.goto('/');

    // Check bottom nav touch targets >= 48px
    const navButtons = page.locator('#bottom-tab-nav button');
    expect(await navButtons.count()).toBe(4);
    for (let i = 0; i < 4; i++) {
      const box = await navButtons.nth(i).boundingBox();
      expect(box?.height ?? 0).toBeGreaterThanOrEqual(48);
    }

    // Tab 2: Setup (Cycle, Séances, Forme, Matos)
    await page.locator('#nav-tab-setup').click();
    await expect(page.locator('h1')).toHaveText(/Setup/i);
    await expect(page.locator('#setup-today-banner')).toBeVisible();
    await expect(page.locator('#cycle-planner-card')).toBeVisible();
    await expect(page.locator('#cycle-quick-strip')).toBeVisible();
    await expect(page.locator('#cycle-progression-card')).toBeVisible();
    await expect(page.locator('#cycle-refresh-perfs-btn')).toBeVisible();
    await expect(page.locator('#cycle-deload-btn')).toBeVisible();
    await expect(page.locator('#cycle-day-drag-0')).toBeVisible();
    await page.locator('#cycle-length-10').click();
    await expect(page.locator('[data-cycle-day-index]')).toHaveCount(10);
    await page.locator('#cycle-refresh-perfs-btn').click();
    await expect(page.locator('#cycle-refresh-preview-sheet')).toBeVisible();
    await page.locator('#cycle-apply-refresh-btn').click();
    await expect(page.locator('#cycle-revert-prev-btn')).toBeVisible();
    await page.locator('#cycle-revert-prev-btn').click();
    await expect(page.locator('#cycle-revert-prev-btn')).toHaveCount(0);
    await page.locator('#cycle-length-7').click();
    await expect(page.locator('[data-cycle-day-index]')).toHaveCount(7);
    await page.locator('#setup-subtab-templates').click();
    await expect(page.locator('#workout-manager-panel')).toBeVisible();
    await expect(page.locator('#manager-ask-ai-btn')).toBeVisible();

    // Regression test: mobile-friendly NumericInput allows clearing & typing duration cleanly without premature clamp
    await page.locator('#manager-new-template-btn').click();
    const durationInput = page.locator('#manager-edit-duration-input');
    await expect(durationInput).toBeVisible();
    await durationInput.fill('');
    await durationInput.fill('55');
    await durationInput.blur();
    await expect(durationInput).toHaveValue('55');
    await page.locator('#template-editor-sheet button[aria-label="Fermer"]').click();

    // Edit Push #1: rename to test auto shortName propagation, drag handle visible, add abs-lsit-floor, join existing Circuit Push (1 circuit box), save & verify instant sync in Entraînement
    await page.locator('#manager-edit-tpl-push-1').click();
    await expect(page.locator('#manager-block-drag-0')).toBeVisible();
    await page.locator('#manager-edit-name-input').fill('Push Planche — Force & Volume');
    await expect(page.locator('#manager-edit-shortname-input')).toHaveValue('Push Planche');
    await page.locator('#manager-add-block-btn').click();
    await page.locator('#manager-add-block-search').fill('L-Sit');
    await page.locator('#manager-add-block-opt-abs-lsit-floor').click();
    await page.locator('button[id^="manager-block-join-circuit-"]').last().click();
    await page.locator('#template-editor-sheet button', { hasText: /Enregistrer la séance/i }).click();

    await page.locator('#manager-tab-pool').click();
    await expect(page.locator('#manager-pool-search')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)).toBeFalsy();
    await page.locator('#setup-subtab-readiness').click();
    await expect(page.locator('#checkin-card')).toBeVisible();
    await page.locator('#setup-subtab-gear').click();
    await expect(page.locator('body')).toContainText(/Vacances/i);
    expect(await page.locator('body').innerText()).not.toMatch(FORBIDDEN_TECH_TERMS);
    expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)).toBeFalsy();

    // Verify Push #1 rename and edit synced immediately into Entraînement with 1 single Circuit Push box
    await page.locator('#nav-tab-workout').click();
    await expect(page.locator('#workout-template-choice-tpl-push-1')).toContainText('Push Planche');
    await page.locator('#workout-template-choice-tpl-push-1').click();
    await expect(page.locator('#preview-circuit-circuit-push-1')).toBeVisible();
    await expect(page.locator('div[id^="preview-circuit-"]')).toHaveCount(1);
    await expect(page.locator('#preview-circuit-circuit-push-1 #preview-exercise-abs-lsit-floor')).toBeVisible();

    // Free session picker + AI dictation modal in Lobby
    await page.locator('#workout-ai-dictate-lobby-btn').click();
    await expect(page.locator('#ai-workout-log-sheet')).toBeVisible();
    await expect(page.locator('#ai-log-mic-btn')).toBeVisible();
    await expect(page.locator('#ai-log-transcript-input')).toBeVisible();
    expect(await page.locator('#ai-workout-log-sheet').innerText()).not.toMatch(FORBIDDEN_TECH_TERMS);
    expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)).toBeFalsy();
    await page.locator('#ai-workout-log-sheet button[aria-label="Fermer"]').click();

    await page.locator('#workout-picker-scope-all').click();
    await page.locator('#workout-template-choice-tpl-abs-circuit').click();
    await expect(page.locator('#preview-circuit-circuit-abs-30-10')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)).toBeFalsy();

    // Tab 3: Progrès (Stats, Records, Progrès, Forme, Outils)
    await page.locator('#nav-tab-progress').click();
    await expect(page.locator('h1')).toHaveCount(1);
    expect(await page.locator('body').innerText()).toMatch(/Équivalents fun|Jalons|Heures totales/i);
    await page.locator('#progress-subtab-records').click();
    await expect(page.locator('#pr-wall-card')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)).toBeFalsy();
    await page.locator('#progress-subtab-perfs').click();
    await expect(page.locator('#pr-history-card')).toBeVisible();
    await page.locator('button', { hasText: /Stretch/i }).first().click();
    await expect(page.locator('body')).toContainText(/90 kg|Straddle/i);
    await page.locator('#progress-subtab-form').click();
    await expect(page.locator('#form-quick-capture-input')).toBeAttached();
    await page.locator('#progress-subtab-tools').click();
    await expect(page.locator('body')).toContainText(/2,5 kg/i);
    expect(await page.locator('body').innerText()).not.toMatch(FORBIDDEN_TECH_TERMS);
    expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)).toBeFalsy();

    // Tab 4: Coach IA & Réglages (searchable exercise picker + 90° official criteria + zero overflow)
    await page.locator('#nav-tab-coach').click();
    await expect(page.locator('h1')).toHaveCount(1);
    await page.locator('button', { hasText: /Vidéo/i }).first().click();
    await expect(page.locator('input[type="file"]')).toBeAttached();
    await page.locator('#video-exercise-picker').click();
    await page.locator('#video-exercise-picker-search').fill('dips');
    await page.locator('#video-exercise-picker-opt-weighted-dip').click();
    await expect(page.locator('#video-exercise-picker')).toContainText('Weighted Dip');
    await page.locator('#video-criteria-toggle-btn').click();
    await expect(page.locator('#video-criteria-card')).toContainText('90°');
    await expect(page.locator('#video-open-form-lab-btn')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)).toBeFalsy();
    await page.locator('button', { hasText: /Bilan|Réglages/i }).first().click();
    await expect(page.locator('input[type="password"]')).toBeVisible();
    await expect(page.locator('#exercise-preferences-card')).toHaveCount(0);
    expect(await page.locator('body').innerText()).not.toMatch(FORBIDDEN_TECH_TERMS);
    expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)).toBeFalsy();
  });

  test('all AI API endpoints reject unauthenticated calls cleanly', async ({ request }) => {
    expect((await request.get('/api/ai/key-status')).status()).toBe(401);
    expect((await request.post('/api/ai/coach-chat', { data: { message: 'test' } })).status()).toBe(401);
    expect((await request.post('/api/ai/analyze-video', { data: { exerciseId: 'weighted-dip' } })).status()).toBe(401);
    expect((await request.post('/api/ai/compare-form', { data: { exerciseId: 'weighted-dip' } })).status()).toBe(401);
    expect((await request.post('/api/ai/parse-workout-log', { data: { transcript: '4x5 tractions 30 kg' } })).status()).toBe(401);
    expect((await request.post('/api/ai/transcribe-audio', { data: { audioBase64: 'A'.repeat(120), mimeType: 'audio/mp4' } })).status()).toBe(401);
    expect((await request.post('/api/account/apply-migrations')).status()).toBe(401);
    expect((await request.get('/api/account/training-config')).status()).toBe(401);
    expect((await request.put('/api/account/training-config', { data: {} })).status()).toBe(401);
  });
});
