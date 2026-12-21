import { useLocation } from "react-router";
import { getGameByPath } from "~/gameCatalog";

const SITE_URL = "https://games.db.rocks";
const SITE_NAME = "DaniB's Games";
const SITE_TITLE = "DaniB's Games: free games for the whole family";
const SITE_DESCRIPTION =
  "Free puzzle, arcade, and memory games made with love for the whole family. No ads, no sign-up.";
const IMAGE = `${SITE_URL}/og-image.jpg`;
const IMAGE_ALT = "DaniB's Games: free games for the whole family";

/**
 * Link preview tags for texts, social posts and search. They live here and not
 * in each route's `meta`, because a route's `meta` replaces the root's, which
 * used to leave every game page without a preview. Reading the catalog means a
 * new game gets its preview for free.
 */
export default function ShareTags() {
  const { pathname } = useLocation();
  const path = pathname.replace(/\/+$/, "") || "/";
  const game = getGameByPath(path);
  // Unlisted pages stay unlisted.
  if (!game && path !== "/" && path !== "/install") return null;

  const url = SITE_URL + (path === "/" ? "/" : path);
  const title = game
    ? `${game.name} · ${SITE_NAME}`
    : path === "/install"
      ? `Put ${SITE_NAME} on your home screen`
      : SITE_TITLE;
  const description = game?.description ?? SITE_DESCRIPTION;

  return (
    <>
      <link rel="canonical" href={url} />
      <meta property="og:url" content={url} />
      <meta property="og:type" content="website" />
      <meta property="og:site_name" content={SITE_NAME} />
      <meta property="og:locale" content="en_US" />
      <meta property="og:title" content={title} />
      <meta property="og:description" content={description} />
      <meta property="og:image" content={IMAGE} />
      <meta property="og:image:secure_url" content={IMAGE} />
      <meta property="og:image:type" content="image/jpeg" />
      <meta property="og:image:width" content="1200" />
      <meta property="og:image:height" content="630" />
      <meta property="og:image:alt" content={IMAGE_ALT} />
      <meta name="twitter:card" content="summary_large_image" />
      <meta name="twitter:title" content={title} />
      <meta name="twitter:description" content={description} />
      <meta name="twitter:image" content={IMAGE} />
      <meta name="twitter:image:alt" content={IMAGE_ALT} />
    </>
  );
}
