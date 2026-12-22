# Thimble & Thorn

Thimble & Thorn is a woodland roguelike deckbuilder for desktop browsers. Lead Burdock the badger and a band of creatures through **The Hedge** and **The Wildwood**, facing Glint and Mother Morel along the way.

## How to play

Choose a path through fights, lost and found stops, rests and traders. Fights reward cards and hazelnuts; use hazelnuts at traders, or rest to heal or improve a card. Defeat Glint to continue into the Wildwood.

Play creatures into forest-layer rows, equip them with gear and use tricks. Acorns pay for cards and refill each turn. Your creatures attack first when you end the turn; protect Burdock from enemies that get through. Cards describe their abilities, and the game offers a combat log and help during fights. You can enter a seed on the title screen to replay a run.

The game saves to this browser's local storage when storage and Web Locks are available. Continue loads the latest save; if another tab changes it, return to the menu and continue there. If autosave is unavailable, progress stays in the current tab and may be lost on reload.

The default build exports feedback as a text-only JSON file; it does not send it. Use the Feedback button and choose **Save to file**.

## Run locally

Install dependencies with `npm ci`, then use:

```bash
npm run dev          # start the development server
npm run build        # build into dist/
npm run build:single # build a single HTML file into dist-single/
npm run preview      # preview the production build
npm test             # run unit tests
npm run test:fit     # run browser tests
npm run typecheck    # check TypeScript
```

Browser tests require Chromium; install it with `npx playwright install chromium`.

## Contributing

Branch from `develop` and open feature pull requests against `develop`. Releases go through a release branch to `main`. See [the development process](docs/process.md) for checks and review, and [Actions hardening](docs/actions-hardening.md) for the current repository protections.

For a security issue, use the repository's private vulnerability reporting feature under its Security tab.
