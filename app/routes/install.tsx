import { Alert, Box, Button, ButtonBase, Container, Typography } from "@mui/material";
import { useState } from "react";
import { Link as RouterLink } from "react-router";
import InstallSteps from "~/components/install/InstallSteps";
import Logo from "~/components/Logo";
import { DISPLAY_FONT } from "~/theme";
import type { Device, IosBrowser } from "~/utils/pwa";
import { useInstallPrompt } from "~/utils/useInstallPrompt";
import type { Route } from "./+types/install";

export function meta({}: Route.MetaArgs) {
  return [
    { title: "Add to your home screen - Games by DaniB" },
    {
      name: "description",
      content: "How to put DaniB's Games on the home screen of your iPhone, iPad or Android device.",
    },
  ];
}

type Phone = "ios" | "android";

const PHONES: { id: Phone; label: string }[] = [
  { id: "ios", label: "iPhone or iPad" },
  { id: "android", label: "Android" },
];

const BROWSER_NAMES: Record<IosBrowser, string | null> = {
  safari: "Safari",
  chrome: "Chrome",
  firefox: "Firefox",
  edge: "Edge",
  other: null,
};

const buttonSx = {
  textTransform: "none",
  fontFamily: DISPLAY_FONT,
  fontWeight: 600,
  fontSize: "1.1rem",
  px: 3,
  py: 1.25,
  borderRadius: "16px",
  color: "white",
  background: "linear-gradient(180deg, #4ade80 0%, #16a34a 100%)",
  boxShadow: "0 5px 0 #14532d",
  "&:hover": { filter: "brightness(1.06)" },
  "&:active": { transform: "translateY(4px)", boxShadow: "0 1px 0 #14532d" },
} as const;

export default function Install() {
  const { device, isInstalled, canPrompt, promptInstall } = useInstallPrompt();
  const [picked, setPicked] = useState<Phone | null>(null);

  const ownPhone: Phone | null = device && device.platform !== "desktop" ? device.platform : null;
  const phone = picked ?? ownPhone ?? "ios";
  // Reading about some other device: show its built-in browser.
  const shown: Device =
    device && device.platform === phone
      ? device
      : { platform: phone, iosBrowser: "safari", isTablet: false };
  const browserName = phone === "ios" ? BROWSER_NAMES[shown.iosBrowser] : null;

  return (
    <Box
      component="main"
      sx={(t) => ({
        minHeight: "calc(100dvh - 76px)",
        mt: "-12px",
        pt: { xs: 4, md: 6 },
        pb: 8,
        bgcolor: "#f6f4fd",
        ...t.applyStyles("dark", { bgcolor: "#0f0c1f" }),
      })}>
      <Container maxWidth="sm">
        <Box sx={{ display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center", mb: 4 }}>
          <Logo size={84} />
          <Typography
            component="h1"
            sx={{
              fontFamily: DISPLAY_FONT,
              fontWeight: 700,
              fontSize: { xs: "2rem", sm: "2.5rem" },
              lineHeight: 1.1,
              color: "text.primary",
              mt: 2.5,
              mb: 1.25,
              textWrap: "balance",
            }}>
            Put the games on your home screen
          </Typography>
          <Typography sx={{ color: "text.secondary", fontSize: "1.05rem", lineHeight: 1.55, maxWidth: 440 }}>
            You'll get an icon that opens straight to the games, with no browser bars in the way.
            There's no app store and nothing to pay for.
          </Typography>
        </Box>

        {isInstalled && (
          <Alert severity="success" sx={{ mb: 3, borderRadius: "16px" }}>
            The games are on this device's home screen. The steps below are here for your other
            devices.
          </Alert>
        )}

        {canPrompt && (
          <Box sx={{ textAlign: "center", mb: 4 }}>
            <Button onClick={() => void promptInstall()} sx={buttonSx}>
              Add to this device
            </Button>
          </Box>
        )}

        <Box
          sx={(t) => ({
            p: { xs: 2, sm: 3 },
            borderRadius: "24px",
            bgcolor: "#ffffff",
            border: "1px solid",
            borderColor: "divider",
            // The device isn't known until the page is running in the browser.
            visibility: device ? "visible" : "hidden",
            ...t.applyStyles("dark", { bgcolor: "#16122c" }),
          })}>
          <Box
            role="group"
            aria-label="Your device"
            sx={(t) => ({
              display: "grid",
              gridTemplateColumns: "1fr 1fr",
              gap: 0.5,
              p: 0.5,
              mb: 3,
              borderRadius: "16px",
              bgcolor: "#f3effe",
              ...t.applyStyles("dark", { bgcolor: "#251e47" }),
            })}>
            {PHONES.map(({ id, label }) => (
              <ButtonBase
                key={id}
                aria-pressed={phone === id}
                onClick={() => setPicked(id)}
                sx={{
                  minHeight: 44,
                  borderRadius: "12px",
                  fontFamily: DISPLAY_FONT,
                  fontWeight: 600,
                  fontSize: "1rem",
                  color: phone === id ? "white" : "text.primary",
                  background: phone === id ? "linear-gradient(135deg, #7c3aed, #db2777)" : "none",
                  "&.Mui-focusVisible": { outline: "3px solid #a78bfa", outlineOffset: 2 },
                }}>
                {label}
              </ButtonBase>
            ))}
          </Box>

          {!ownPhone && (
            <Typography sx={{ mb: 2.5, color: "text.primary" }}>
              Open <strong>games.db.rocks</strong> on your phone or tablet, then:
            </Typography>
          )}
          {ownPhone === phone && browserName && (
            <Typography sx={{ mb: 2.5, color: "text.primary" }}>
              Here's how in <strong>{browserName}</strong>:
            </Typography>
          )}

          <InstallSteps device={shown} />

          {phone === "ios" && (
            <Typography sx={{ mt: 3, fontSize: "0.92rem", lineHeight: 1.55, color: "text.secondary" }}>
              {ownPhone !== "ios" && (
                <>
                  Those steps are for Safari. In Chrome, the Share button is at the right end of the
                  address bar.{" "}
                </>
              )}
              {ownPhone === "ios" && shown.iosBrowser === "other" && (
                <>
                  If there's no Share button here, open <strong>games.db.rocks</strong> in Safari and
                  start from there.{" "}
                </>
              )}
              Games opened from the icon keep their own saves. Anything you've already started stays
              in your browser and won't move over.
            </Typography>
          )}
        </Box>

        <Box sx={{ textAlign: "center", mt: 4 }}>
          <Button component={RouterLink} to="/" sx={buttonSx}>
            Back to the games
          </Button>
        </Box>
      </Container>
    </Box>
  );
}
