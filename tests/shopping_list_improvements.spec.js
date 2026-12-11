const { test, expect } = require('@playwright/test');
const { mockFirebase, setMockState } = require('./mockFirebase');

test.describe('Shopping List Improvements', () => {
    test('defaults to shopping list tab on open', async ({ page }) => {
        await mockFirebase(page);
        await page.goto('http://localhost:3000');

        const container = page.locator('.app-container');
        await expect(container).toHaveClass(/shop-mode/);
        await expect(container).not.toHaveClass(/home-mode/);
    });

    test('displays number of checkboxes (not sum of counts) on shopping list', async ({ page }) => {
        await mockFirebase(page, {
            lists: [{
                id: 'list-1',
                name: 'Grocery List',
                theme: 'var(--theme-blue)',
                accent: 'var(--theme-amber)',
                homeSections: [{ id: 'sec-h-def', name: 'Uncategorized' }],
                shopSections: [{ id: 'sec-s-def', name: 'Uncategorized' }],
                items: [
                    { id: '1', text: 'Apples', homeSectionId: 'sec-h-def', shopSectionId: 'sec-s-def', homeIndex: 0, shopIndex: 0, haveCount: 0, wantCount: 3, shopCompleted: false },
                    { id: '2', text: 'Bananas', homeSectionId: 'sec-h-def', shopSectionId: 'sec-s-def', homeIndex: 1, shopIndex: 1, haveCount: 0, wantCount: 2, shopCompleted: false },
                    { id: '3', text: 'Milk', homeSectionId: 'sec-h-def', shopSectionId: 'sec-s-def', homeIndex: 2, shopIndex: 2, haveCount: 1, wantCount: 1, shopCompleted: false }
                ]
            }]
        });
        await page.goto('http://localhost:3000');

        // Ensure edit mode is off so we are in active shopping view
        const container = page.locator('.app-container');
        if (await container.evaluate(el => !el.classList.contains('hide-drag-handles'))) {
            await page.click('#toolbar-reorder');
        }

        const countEl = page.locator('#shop-item-count');
        await expect(countEl).toBeVisible();
        await expect(countEl).toHaveText('2 items');

        // Check off Apples -> 1 / 2 items
        await page.locator('.grocery-item[data-id="1"] .shop-check-area').click();
        await expect(countEl).toHaveText('1 / 2 items');

        // Switch to Home mode -> count is hidden
        await page.click('#toolbar-mode');
        await expect(container).toHaveClass(/home-mode/);
        await expect(countEl).toBeHidden();
    });

    test('does not sync UI state (mode, editMode, currentListId) across devices', async ({ page }) => {
        await mockFirebase(page, {
            lists: [
                {
                    id: 'list-1',
                    name: 'List 1',
                    theme: 'var(--theme-blue)',
                    homeSections: [{ id: 'sec-h-1', name: 'Uncategorized' }],
                    shopSections: [{ id: 'sec-s-def', name: 'Uncategorized' }],
                    items: [
                        { id: '1', text: 'Bread', homeSectionId: 'sec-h-1', shopSectionId: 'sec-s-def', homeIndex: 0, shopIndex: 0, haveCount: 0, wantCount: 1, shopCompleted: false }
                    ]
                },
                {
                    id: 'list-2',
                    name: 'List 2',
                    theme: 'var(--theme-green)',
                    homeSections: [{ id: 'sec-h-2', name: 'Uncategorized' }],
                    shopSections: [{ id: 'sec-s-def', name: 'Uncategorized' }],
                    items: []
                }
            ],
            currentListId: 'list-1'
        });
        await page.goto('http://localhost:3000');

        const container = page.locator('.app-container');
        await expect(container).toHaveClass(/shop-mode/);

        // Turn off editMode locally
        if (await container.evaluate(el => !el.classList.contains('hide-drag-handles'))) {
            await page.click('#toolbar-reorder');
        }
        await expect(container).toHaveClass(/hide-drag-handles/);

        // Remote device pushes update with different UI state (mode: 'home', editMode: true, currentListId: 'list-2')
        // and a new item in List 1
        await setMockState(page, {
            mode: 'home',
            editMode: true,
            currentListId: 'list-2',
            lists: [
                {
                    id: 'list-1',
                    name: 'List 1',
                    theme: 'var(--theme-blue)',
                    homeSections: [{ id: 'sec-h-1', name: 'Uncategorized' }],
                    shopSections: [{ id: 'sec-s-def', name: 'Uncategorized' }],
                    items: [
                        { id: '1', text: 'Bread', homeSectionId: 'sec-h-1', shopSectionId: 'sec-s-def', homeIndex: 0, shopIndex: 0, haveCount: 0, wantCount: 1, shopCompleted: false },
                        { id: '2', text: 'Eggs', homeSectionId: 'sec-h-1', shopSectionId: 'sec-s-def', homeIndex: 1, shopIndex: 1, haveCount: 0, wantCount: 1, shopCompleted: false }
                    ]
                },
                {
                    id: 'list-2',
                    name: 'List 2',
                    theme: 'var(--theme-green)',
                    homeSections: [{ id: 'sec-h-2', name: 'Uncategorized' }],
                    shopSections: [{ id: 'sec-s-def', name: 'Uncategorized' }],
                    items: []
                }
            ]
        });

        // Local UI state should be preserved: still in shop-mode, hide-drag-handles, List 1
        await expect(container).toHaveClass(/shop-mode/);
        await expect(container).toHaveClass(/hide-drag-handles/);
        await expect(page.locator('#current-list-name')).toHaveText('List 1');
        // Data update (Eggs) should still appear
        await expect(page.locator('.grocery-item[data-id="2"]')).toBeVisible();
    });

    test('saves scroll location per tab when switching between tabs', async ({ page }) => {
        const items = Array.from({ length: 40 }, (_, i) => ({
            id: `item-${i}`,
            text: `Grocery Item ${i + 1}`,
            homeSectionId: 'sec-h-def',
            shopSectionId: 'sec-s-def',
            homeIndex: i,
            shopIndex: i,
            haveCount: 0,
            wantCount: 1,
            shopCompleted: false
        }));

        await mockFirebase(page, {
            lists: [{
                id: 'list-1',
                name: 'Grocery List',
                theme: 'var(--theme-blue)',
                homeSections: [{ id: 'sec-h-def', name: 'Uncategorized' }],
                shopSections: [{ id: 'sec-s-def', name: 'Uncategorized' }],
                items
            }]
        });
        await page.setViewportSize({ width: 400, height: 600 });
        await page.goto('http://localhost:3000');

        // Scroll down in Shop mode
        await page.evaluate(() => window.scrollTo({ top: 300, behavior: 'instant' }));
        expect(await page.evaluate(() => window.scrollY)).toBeGreaterThanOrEqual(250);
        const shopScrollY = await page.evaluate(() => window.scrollY);

        // Switch to Home mode -> should start at top (0)
        await page.click('#toolbar-mode');
        await expect(page.locator('.app-container')).toHaveClass(/home-mode/);
        await page.waitForTimeout(300);
        expect(await page.evaluate(() => window.scrollY)).toBe(0);

        // Scroll down in Home mode
        await page.evaluate(() => window.scrollTo({ top: 150, behavior: 'instant' }));
        const homeScrollY = await page.evaluate(() => window.scrollY);
        expect(homeScrollY).toBeGreaterThanOrEqual(100);

        // Switch back to Shop mode -> should restore shopScrollY
        await page.click('#toolbar-mode');
        await expect(page.locator('.app-container')).toHaveClass(/shop-mode/);
        await page.waitForTimeout(300);
        expect(await page.evaluate(() => window.scrollY)).toBe(shopScrollY);

        // Switch back to Home mode -> should restore homeScrollY
        await page.click('#toolbar-mode');
        await expect(page.locator('.app-container')).toHaveClass(/home-mode/);
        await page.waitForTimeout(300);
        expect(await page.evaluate(() => window.scrollY)).toBe(homeScrollY);
    });

    test('moves checked items to the bottom of the shopping list', async ({ page }) => {
        await mockFirebase(page, {
            lists: [{
                id: 'list-1',
                name: 'Grocery List',
                theme: 'var(--theme-blue)',
                homeSections: [{ id: 'sec-h-def', name: 'Uncategorized' }],
                shopSections: [{ id: 'sec-s-def', name: 'Uncategorized' }],
                items: [
                    { id: 'a', text: 'Apples', homeSectionId: 'sec-h-def', shopSectionId: 'sec-s-def', homeIndex: 0, shopIndex: 0, haveCount: 0, wantCount: 1, shopCompleted: false },
                    { id: 'b', text: 'Bananas', homeSectionId: 'sec-h-def', shopSectionId: 'sec-s-def', homeIndex: 1, shopIndex: 1, haveCount: 0, wantCount: 1, shopCompleted: false },
                    { id: 'c', text: 'Carrots', homeSectionId: 'sec-h-def', shopSectionId: 'sec-s-def', homeIndex: 2, shopIndex: 2, haveCount: 0, wantCount: 1, shopCompleted: false }
                ]
            }]
        });
        await page.goto('http://localhost:3000');

        // Ensure edit mode is off
        const container = page.locator('.app-container');
        if (await container.evaluate(el => !el.classList.contains('hide-drag-handles'))) {
            await page.click('#toolbar-reorder');
        }

        const getOrder = () => page.locator('.section-items-list.shop-mode .shop-chip').evaluateAll(els => els.map(el => el.dataset.id));
        expect(await getOrder()).toEqual(['a', 'b', 'c']);

        // Check off Apples ('a')
        await page.locator('.grocery-item[data-id="a"] .shop-check-area').click();
        await expect(page.locator('.grocery-item[data-id="a"]')).toHaveClass(/completed/);
        expect(await getOrder()).toEqual(['b', 'c', 'a']);

        // Uncheck Apples ('a') -> returns to original position
        await page.locator('.grocery-item[data-id="a"] .shop-check-area').click();
        await expect(page.locator('.grocery-item[data-id="a"]')).not.toHaveClass(/completed/);
        await expect.poll(getOrder).toEqual(['a', 'b', 'c']);
    });
});
