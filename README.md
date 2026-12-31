# Thimble & Thorn

Thimble & Thorn is a woodland roguelike deckbuilder for desktop browsers. Lead Burdock the badger and a band of creatures through **The Hedge** and **The Wildwood**, facing Glint and Mother Morel along the way.

## How to play

Choose a path through fights, lost and found stops, rests and traders. Each area's map is drawn from the run's seed, both its shape and its stops, so a map may have no trader or no rest, though every run has at least one trader. A seed now gives different maps from earlier versions; a saved run keeps the map it started with. Fights reward cards and hazelnuts; use hazelnuts at traders, or rest to heal or improve a card. Wildwood traders charge more than those in the Hedge. Buying Hedge Mend heals Burdock 5 at once instead of adding a card to your deck. Defeat Glint to continue into the Wildwood. In a small window or with enlarged text, scroll vertically during a fight to see all four rows and reach your hand.

Play creatures into forest-layer rows, equip them with gear and use tricks. Acorns pay for cards and refill each turn. Your creatures attack first when you end the turn; protect Burdock from enemies that get through. Cards describe their abilities, and the game offers a combat log and help during fights. Your first fight names the rows that hold enemies, and selecting an enemy shows its next action. The log explains damage reduced by Braced or Thick skin and hits blocked by Guard. It also shows how much damage Pierce carries to the next enemy or leaves unused at the end of a row. You can enter a seed on the title screen to replay a run, and hover or focus its sample cards to read them.

The game saves to this browser's local storage when storage and Web Locks are available. Continue loads the latest save; if another tab changes it, return to the menu and continue there. If autosave is unavailable, progress stays in the current tab and may be lost on reload.

Runs saved in version 0.4.0 still open. Two cards have new names, Sedge (was Thistledown) and Morning Dew (was Dewfall); they work as before, and an old save shows the new names.

If you have a run you can resume, **Start a new run** asks before replacing it. Press Escape or choose **Cancel** to keep your progress. A damaged save is declined with a notice, and you can start a fresh run. If the game cannot be displayed, an error screen lets you reload or start a new run.

The default build exports feedback as a text-only JSON file; it does not send it. Use the Feedback button and choose **Save to file**.

See the [0.4.0 release notes](docs/releases/0.4.0.md) for what changed.

## Run locally

Use Node 22.13 or later within the 22.x series; CI uses Node 22. The test runner requires at least Node 22.12 in that series. `npm test` also needs `python3` on your path, for the card-art generator tests. Clone the repository, install dependencies and start the development server:

```bash
git clone https://github.com/C-Azzone416/thimble-and-thorn.git
cd thimble-and-thorn
npm ci
npm run dev
```

Open the address printed by the development server in a desktop browser. Other commands:

```bash
npm run build        # build into dist/
npm run build:single # build a single HTML file into dist-single/
npm run build:e2e    # build for browser tests into dist-e2e/ (not for players)
npm run preview      # preview the production build (run npm run build first)
npm test             # run unit tests
npm run test:fit     # run browser tests
npm run typecheck    # check app, tests and tool configurations
```

The pictures in `src/art/` are committed. Scripts draw only the cards listed in `scripts/card-layers.json` (`python3 scripts/make-card-art.py`) and three route maps (`scripts/make-woodland-art.mjs` and `scripts/make-wetland-art.mjs`); edit those through their scripts. The other pictures are finished drawings with no script, so change the file itself. `npm test` fails if a script would change a committed picture.

For testing, `?start=wildwood` (optionally `&seed=7`) starts a run in the Wildwood with its own save slot. It works only in the development server and the browser-test build; the public builds ignore it.

Run `npm run hooks:install` to install the pre-push check described in the development process. Browser tests require Chromium; install it with `npx playwright install chromium`.

## Contributing

For every non-release change, branch from `develop` and open a pull request against `develop`. Releases go through a release branch to `main`. See [the development process](docs/process.md) for checks and review, and [Actions hardening](docs/actions-hardening.md) for the current repository protections.

To report a security issue privately, open the repository's **Security and quality** tab and select **Report a vulnerability**.
