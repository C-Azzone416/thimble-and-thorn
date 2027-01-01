# Thimble & Thorn

Thimble & Thorn is a woodland roguelike deckbuilder for desktop browsers. Lead Burdock the badger and a band of creatures through three acts, **The Hedge**, **The Wildwood** and **The Old House**, facing Glint, Mother Morel and Cinder along the way.

## How to play

Choose a path through fights, lost and found, rests and traders. The map shows Burdock’s health, each stop’s time and what it offers before you travel. Every route has a rest after the opener; no map can leave you without a healing opportunity. Fights reward cards and hazelnuts. Skip a reward or found card for 2 hazelnuts. Ordinary fights do not heal Burdock; marked special fights can still heal. At a rest choose one: heal up to 8, improve one card, or remove one card free. Decks cannot be thinned below five cards.

Paid removal costs 8, then 12, 16, 20 and at most 24 hazelnuts across the whole run, in every act; free rest removals do not increase that price. Hedge buying prices are 10 for a common card, 12 for gear and 16 for an uncommon card; later acts charge 20/24/28. Hedge Mend heals 5 at once instead of adding a card. Dawn shops offer one half-price removal; dusk shops discount one item by 25%; night shops guarantee an uncommon card and gear at 25% extra. Discounts and premiums round up. Shop creatures favor the time, with an off-time creature choice too; existing dawn/dusk starters can appear again, without adding new wake abilities. Day has ordinary prices. Stop times start with weights of 50% day, 20% dawn, 20% dusk and 10% night; distinct times at forks constrain the final mix. Openers stay at dawn.

Glint is fought by day, Mother Morel at dusk and Cinder at night, visible from the start of each act. Defeat Glint to enter the Wildwood and recover up to 3 health, then Mother Morel to enter the Old House and recover up to 4. Your deck, remaining health, hazelnuts, paid-removal count and acorn pouch carry over. Cinder wins the run. Time bonuses at rests/lost-and-found, extra wake creatures and harder night fights are not part of this step. In a short window or with enlarged text, scroll to reach every choice.

The three rows, Canopy, Undergrowth and Roots, are the same in every act. Enemies in the Old House have rules of their own: select one to read them and see what it does next. Five cards are found only there. The last boss shows each move a turn ahead.

Play creatures into forest-layer rows, equip them with gear and use tricks. Acorns pay for cards and refill each turn. Your creatures attack first when you end the turn; protect Burdock from enemies that get through. Cards describe their abilities, and the game offers a combat log and help during fights. Your first fight names the rows that hold enemies, and selecting an enemy shows its next action. The log explains damage reduced by Braced or Thick skin and hits blocked by Guard. It also shows how much damage Pierce carries to the next enemy or leaves unused at the end of a row. You can enter a seed on the title screen to replay a run, and hover or focus its sample cards to read them.

In short desktop windows, hand cards show the whole picture beside their rules. Hover a hand card or focus it with the keyboard to read a full-size copy, including long seasoned rules; Escape closes the preview. Trader and reward cards also keep the whole painting in view.

The game saves to this browser's local storage when storage and Web Locks are available. Continue loads the latest save; if another tab changes it, return to the menu and continue there. If autosave is unavailable, progress stays in the current tab and may be lost on reload.

The economy, route and time rules have changed, so unfinished runs saved before this step cannot be continued. The title screen says so, and you start a new run. Two cards have new names, Sedge (was Thistledown) and Morning Dew (was Dewfall); they work as before.

If you have a run you can resume, **Start a new run** asks before replacing it. Press Escape or choose **Cancel** to keep your progress. A damaged save is declined with a notice, and you can start a fresh run. If the game cannot be displayed, an error screen lets you reload or start a new run.

The default build exports feedback as a text-only JSON file; it does not send it. Use the Feedback button and choose **Save to file**.

See the [0.4.0 release notes](docs/releases/0.4.0.md) for what changed last, and the [notes for the next release](docs/releases/next.md) for what is coming.

## Run locally

Use Node 22.13 or later within the 22.x series; CI uses Node 22. The test runner requires at least Node 22.12 in that series. `npm test` also needs `python3` on your path, for the card-art generator tests. Clone the repository, install dependencies and start the development server:

```bash
git clone https://github.com/C-Azzone416/thimble-and-thorn.git
cd thimble-and-thorn
npm ci
npm run dev
```

Open the address printed by the development server in a desktop browser. Or let one command start the server and open the game for you:

```bash
npm run play         # play from the start
npm run play:act3    # start straight in the Old House, with a deck to match
```

Other commands:

```bash
npm run build        # build into dist/
npm run build:single # build a single HTML file into dist-single/
npm run build:e2e    # build for browser tests into dist-e2e/ (not for players)
npm run preview      # preview the production build (run npm run build first)
npm test             # run unit tests
npm run test:fit     # run browser tests
npm run typecheck    # check app, tests and tool configurations
```

The pictures in `src/art/` are committed. The Old House art is all in, one file per picture; to change one, replace its file. The [Act 3 art list](docs/act-3/art-list.md) says what each one shows, and the [design notes](docs/act-3/design.md) explain the act. Scripts draw only the cards listed in `scripts/card-layers.json` (`python3 scripts/make-card-art.py`) and three route maps (`scripts/make-woodland-art.mjs` and `scripts/make-wetland-art.mjs`); edit those through their scripts. The other pictures are finished drawings with no script, so change the file itself. `npm test` fails if a script would change a committed picture.

For testing, `?start=wildwood` or `?start=house` (optionally with `&seed=7`) starts a run in that area with its own save slot. A saved test run opens again when you reload; to begin a new one in the same area, use the game's Menu button, where you can also type a seed. It works only in the development server and the browser-test build; the public builds ignore it.

Run `npm run hooks:install` to install the pre-push check described in the development process. Browser tests require Chromium; install it with `npx playwright install chromium`.

## Contributing

For every non-release change, branch from `develop` and open a pull request against `develop`. Releases go through a release branch to `main`. See [the development process](docs/process.md) for checks and review, and [Actions hardening](docs/actions-hardening.md) for the current repository protections.

To report a security issue privately, open the repository's **Security and quality** tab and select **Report a vulnerability**.
