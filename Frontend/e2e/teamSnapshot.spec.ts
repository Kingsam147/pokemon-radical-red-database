import { test, expect, Page } from '@playwright/test';

type SavedSnapshot = {
  turns: { id: string; parentId: string | null; branchId: string; turnNumber: number; player1Bench: ({ name: string; allMoves: unknown[] } | null)[] }[];
  p2TeamName: string | null;
};

const json = (body: unknown) => ({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });

// Every backend call the page makes on load, answered as an empty guest account. The guest
// starter Pikachu is seeded onto the bench client-side, which gives the tests a team to save.
async function stubGuestRoutes(page: Page) {
  await page.route('**/.well-known/openid-configuration', route =>
    route.fulfill(json({
      issuer: 'https://dev-test.auth0.com/',
      authorization_endpoint: 'https://dev-test.auth0.com/authorize',
      token_endpoint: 'https://dev-test.auth0.com/oauth/token',
      jwks_uri: 'https://dev-test.auth0.com/.well-known/jwks.json',
    }))
  );
  await page.route('**/.well-known/jwks.json', route => route.fulfill(json({ keys: [] })));
  await page.route('**/oauth/token', route => route.abort());
  await page.route('**/api/guest/init', route => route.fulfill(json({})));

  const miscKeys: Record<string, string> = {
    abilities: 'abilitiesData', items: 'items', natures: 'natures',
    moves: 'movesData', types: 'types', statuses: 'statuses',
  };
  for (const endpoint of Object.keys(miscKeys)) {
    await page.route(`**/misc/${endpoint}`, route => route.fulfill(json({ [miscKeys[endpoint]]: {} })));
  }
  await page.route('**/misc/version', route => route.fulfill(json({ version: 'v-test' })));
  await page.route('**/teams/1', route => route.fulfill(json({ allTeams: {} })));
  await page.route('**/teams/2', route => route.fulfill(json({ allTeams: {} })));
  await page.route('**/myBoxes/count', route => route.fulfill(json({ count: 1 })));
  await page.route('**/myBoxes/0', route => route.fulfill(json({ box: {} })));
  await page.route('**/teams/1/*', route => route.fulfill(json({ message: 'saved', currentBox: {} })));
}

// Snapshot writes are kept per team name; reads return whatever was last written, or null
// when `serveSaved` is off (a team saved before snapshots existed).
async function stubSnapshotRoutes(page: Page, serveSaved = true) {
  const saved = new Map<string, SavedSnapshot>();
  await page.route('**/teams/1/*/snapshot', route => {
    const teamName = decodeURIComponent(new URL(route.request().url()).pathname.split('/')[3]);
    if (route.request().method() === 'PUT') {
      saved.set(teamName, route.request().postDataJSON() as SavedSnapshot);
      return route.fulfill(json({ message: 'saved' }));
    }
    return route.fulfill(json({ snapshot: serveSaved ? saved.get(teamName) ?? null : null }));
  });
  return saved;
}

const turnTabs = (page: Page) => page.getByRole('tab', { name: /^Turn \d+$/ });

async function saveTeamAs(page: Page, name: string): Promise<string> {
  let offeredName = '';
  page.once('dialog', dialog => {
    offeredName = dialog.defaultValue();
    void dialog.accept(name);
  });
  await page.getByRole('button', { name: 'Save Team' }).click();
  await expect(page.getByLabel('Select Team 1')).toHaveValue(name);
  await expect(page.getByRole('button', { name: 'Save Team' })).toBeEnabled();
  return offeredName;
}

async function loadPageWithStarter(page: Page) {
  await page.goto('/');
  await expect(page.getByLabel('Select Team 1')).toHaveValue('Example Pikachu Team', { timeout: 15000 });
}

test.describe('Saving a team also saves its turn snapshot', () => {
  test('the snapshot holds every turn and the enemy team, without Player 1 move lists', async ({ page }) => {
    await stubGuestRoutes(page);
    const saved = await stubSnapshotRoutes(page);
    await loadPageWithStarter(page);

    await page.getByRole('button', { name: 'Add Turn' }).click();
    await expect(turnTabs(page)).toHaveCount(2);

    const offeredName = await saveTeamAs(page, 'Alpha');

    expect(offeredName).toBe('');
    await expect.poll(() => saved.get('Alpha')?.turns.length).toBe(2);
    const snapshot = saved.get('Alpha')!;
    // The guest's enemy side is the preloaded trainer preview, so a trainer name is saved.
    expect(snapshot.p2TeamName).toEqual(expect.stringMatching(/\S/));
    expect(snapshot.turns[0].player1Bench[0]?.name).toBe('Pikachu');
    expect(snapshot.turns[0].player1Bench[0]?.allMoves).toEqual([]);
  });

  test('saving again offers the current team name and replaces its snapshot', async ({ page }) => {
    await stubGuestRoutes(page);
    const saved = await stubSnapshotRoutes(page);
    await loadPageWithStarter(page);

    await saveTeamAs(page, 'Alpha');
    await expect.poll(() => saved.get('Alpha')?.turns.length).toBe(1);

    await page.getByRole('button', { name: 'Add Turn' }).click();
    const offeredName = await saveTeamAs(page, 'Alpha');

    expect(offeredName).toBe('Alpha');
    await expect.poll(() => saved.get('Alpha')?.turns.length).toBe(2);
  });

  test('selecting a saved team restores its turns and starts on Turn 1', async ({ page }) => {
    await stubGuestRoutes(page);
    await stubSnapshotRoutes(page);
    await loadPageWithStarter(page);

    await page.getByRole('button', { name: 'Add Turn' }).click();
    await saveTeamAs(page, 'Alpha');

    await page.getByRole('button', { name: 'Add Turn' }).click();
    await page.getByRole('button', { name: 'Add Turn' }).click();
    await saveTeamAs(page, 'Beta');
    await expect(turnTabs(page)).toHaveCount(4);

    await page.getByLabel('Select Team 1').selectOption('Alpha');

    await expect(turnTabs(page)).toHaveCount(2);
    await expect(page.getByRole('tab', { name: 'Turn 1' })).toHaveAttribute('aria-selected', 'true');
  });

  test('a team with no snapshot starts a fresh single-turn timeline', async ({ page }) => {
    await stubGuestRoutes(page);
    await stubSnapshotRoutes(page, false);
    await loadPageWithStarter(page);

    await saveTeamAs(page, 'Alpha');
    await page.getByRole('button', { name: 'Add Turn' }).click();
    await saveTeamAs(page, 'Beta');
    await page.getByRole('button', { name: 'Add Turn' }).click();
    await expect(turnTabs(page)).toHaveCount(3);

    await page.getByLabel('Select Team 1').selectOption('Alpha');

    await expect(turnTabs(page)).toHaveCount(1);
  });
});

const allTurnTabs = (page: Page) => page.getByRole('tab', { name: /^Turn \d+[A-Za-z0-9]*$/ });

test.describe('Branching and removing turns', () => {
  test('Branch Turn starts a new row from the selected turn and selects it', async ({ page }) => {
    await stubGuestRoutes(page);
    await stubSnapshotRoutes(page);
    await loadPageWithStarter(page);

    await page.getByRole('button', { name: 'Add Turn' }).click();
    await page.getByRole('tab', { name: 'Turn 1', exact: true }).click();
    await page.getByRole('button', { name: 'Branch Turn' }).click();

    await expect(page.getByRole('tab', { name: 'Turn 2A' })).toHaveAttribute('aria-selected', 'true');
    await expect(turnTabs(page)).toHaveCount(2);

    await page.getByRole('button', { name: 'Add Turn' }).click();
    await expect(page.getByRole('tab', { name: 'Turn 3A' })).toHaveAttribute('aria-selected', 'true');
    await expect(turnTabs(page)).toHaveCount(2);
  });

  test('right-click offers branching and removes a turn with everything after it', async ({ page }) => {
    await stubGuestRoutes(page);
    await stubSnapshotRoutes(page);
    await loadPageWithStarter(page);

    await page.getByRole('button', { name: 'Add Turn' }).click();
    await page.getByRole('button', { name: 'Add Turn' }).click();
    await page.getByRole('tab', { name: 'Turn 2', exact: true }).click({ button: 'right' });
    await page.getByRole('menuitem', { name: 'Branch from here' }).click();
    await expect(page.getByRole('tab', { name: 'Turn 3A' })).toHaveAttribute('aria-selected', 'true');
    await expect(allTurnTabs(page)).toHaveCount(4);

    await page.getByRole('tab', { name: 'Turn 2', exact: true }).click({ button: 'right' });
    await page.getByRole('menuitem', { name: 'Remove turn' }).click();

    await expect(allTurnTabs(page)).toHaveCount(1);
    await expect(page.getByRole('tab', { name: 'Turn 1', exact: true })).toHaveAttribute('aria-selected', 'true');
  });

  test('Turn 1 cannot be removed', async ({ page }) => {
    await stubGuestRoutes(page);
    await stubSnapshotRoutes(page);
    await loadPageWithStarter(page);

    await page.getByRole('tab', { name: 'Turn 1', exact: true }).click({ button: 'right' });
    await expect(page.getByRole('menuitem', { name: 'Remove turn' })).toHaveAttribute('aria-disabled', 'true');
  });

  test('a saved team keeps its branches and restores them', async ({ page }) => {
    await stubGuestRoutes(page);
    const saved = await stubSnapshotRoutes(page);
    await loadPageWithStarter(page);

    await page.getByRole('button', { name: 'Add Turn' }).click();
    await page.getByRole('button', { name: 'Branch Turn' }).click();
    await saveTeamAs(page, 'Alpha');
    await expect.poll(() => saved.get('Alpha')?.turns.map((turn) => turn.branchId)).toEqual(['main', 'main', 'A']);

    await page.getByRole('button', { name: 'Add Turn' }).click();
    await saveTeamAs(page, 'Beta');
    await page.getByLabel('Select Team 1').selectOption('Alpha');

    await expect(allTurnTabs(page)).toHaveCount(3);
    await expect(page.getByRole('tab', { name: 'Turn 3A' })).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Turn 1', exact: true })).toHaveAttribute('aria-selected', 'true');
  });
});
