# Home screen install, icons and link previews

Added 2026-12-21, modeled on FanScout (`fanscoutapp`) and hifive.rocks.

## Install instructions
- `/install` (`app/routes/install.tsx`) has the steps. It detects the device and
  browser (`app/utils/pwa.ts`) and shows matching steps from `InstallSteps.tsx`.
- `InstallCard.tsx` is the home page nudge: phones and tablets only, hidden once
  installed, and gone for two weeks after closing it.
- `useInstallPrompt.ts` catches Chrome's install event, so Android gets a one-tap
  button when Chrome offers it. The mobile menu and the footer also link to `/install`.
- Safari's Share button has moved between iOS versions, so that step also says
  where to look if it isn't visible. Recheck after big iOS releases.

## Saves on iPhone and iPad
iOS gives a home screen app its own storage, separate from the browser. Saves
live in localStorage, so games already started don't move to the icon. The page says so.

## Service worker
There isn't one, unlike FanScout. Adding to the home screen works without it, and
one could serve old builds from its cache. It would be needed for offline play.

## Icons and preview image
`npm run share-assets` draws every icon and `og-image.jpg` into `public/`
(needs Google Chrome). The preview shows the first 12 games in the catalog, so
rerun it after adding a game. Phones keep the old icon until it is removed and added again.

## Link preview tags
`app/components/ShareTags.tsx` writes them for the home page, `/install` and every
game in the catalog. Don't add `og:` tags to a route's `meta`. `/e` gets none on purpose.
