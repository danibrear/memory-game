import MenuRoundedIcon from "@mui/icons-material/MenuRounded";
import { Box, Stack, Typography, type Theme } from "@mui/material";
import type { ReactNode } from "react";
import type { Device } from "~/utils/pwa";
import {
  AddToHomeGlyph,
  HomeScreenGlyph,
  MobileInstallGlyph,
  MoreGlyph,
  ShareGlyph,
} from "./InstallGlyphs";

/** Where a button sits in the browser, for the little phone drawing. */
type Position = "bottom-center" | "bottom-right" | "top-right";

interface Step {
  glyph: ReactNode;
  text: ReactNode;
  /** Left out for steps that happen in a menu instead of the browser's bars. */
  position?: Position;
}

const accent = (t: Theme) => ({
  color: "#7c3aed",
  ...t.applyStyles("dark", { color: "#c4b5fd" }),
});

/** A miniature phone with the button to look for lit up in place. */
function PhoneHint({ position, glyph }: { position?: Position; glyph: ReactNode }) {
  const bar = position && (
    <Box
      sx={{
        display: "flex",
        justifyContent: position === "bottom-center" ? "center" : "flex-end",
        p: "3px",
        borderRadius: "7px",
        bgcolor: "action.hover",
      }}>
      <Box
        sx={{
          display: "grid",
          placeItems: "center",
          width: 24,
          height: 24,
          borderRadius: "50%",
          color: "white",
          background: "linear-gradient(135deg, #7c3aed, #db2777)",
          "& svg": { fontSize: 15 },
        }}>
        {glyph}
      </Box>
    </Box>
  );

  return (
    <Box
      aria-hidden
      sx={{
        flexShrink: 0,
        display: "flex",
        flexDirection: position === "top-right" ? "column" : "column-reverse",
        width: 62,
        height: 100,
        p: "4px",
        borderRadius: "14px",
        border: "2px solid",
        borderColor: "divider",
        bgcolor: "background.paper",
      }}>
      {bar}
      <Box sx={{ flex: 1, display: "grid", placeItems: "center" }}>
        {position ? (
          <Stack spacing="5px" sx={{ width: "78%" }}>
            {["100%", "70%", "85%"].map((width) => (
              <Box key={width} sx={{ height: 4, width, borderRadius: 2, bgcolor: "action.selected" }} />
            ))}
          </Stack>
        ) : (
          <Box sx={(t) => ({ display: "flex", "& svg": { fontSize: 34 }, ...accent(t) })}>{glyph}</Box>
        )}
      </Box>
    </Box>
  );
}

const ADD_ROW: Step = {
  glyph: <AddToHomeGlyph />,
  text: (
    <>
      Scroll down and tap <strong>Add to Home Screen</strong>. If it isn't in the list, tap{" "}
      <strong>View More</strong> first.
    </>
  ),
};

const IOS_FINISH: Step = {
  glyph: <HomeScreenGlyph />,
  text: (
    <>
      Leave <strong>Open as Web App</strong> on if you see it, then tap <strong>Add</strong>.
    </>
  ),
};

function iosFirstStep({ iosBrowser, isTablet }: Device): Step {
  switch (iosBrowser) {
    case "chrome":
      return {
        glyph: <ShareGlyph />,
        position: "top-right",
        text: (
          <>
            Tap the <strong>Share</strong> button at the right end of the address bar.
          </>
        ),
      };
    case "firefox":
      return {
        glyph: <MenuRoundedIcon />,
        position: isTablet ? "top-right" : "bottom-right",
        text: (
          <>
            Open the <strong>menu</strong>, then tap <strong>Share</strong>.
          </>
        ),
      };
    case "edge":
      return {
        glyph: <MoreGlyph />,
        position: isTablet ? "top-right" : "bottom-center",
        text: (
          <>
            Open the <strong>•••</strong> menu, then tap <strong>Share</strong>.
          </>
        ),
      };
    default:
      // Safari has moved this button in each recent iOS version, and people can
      // choose a layout too, so say what to do when it isn't in plain sight.
      return {
        glyph: <ShareGlyph />,
        position: isTablet ? "top-right" : "bottom-center",
        text: (
          <>
            Tap the <strong>Share</strong> button. If you don't see it, open the menu next to the
            address bar (<strong>•••</strong> or <strong>☰</strong>) and tap <strong>Share</strong>{" "}
            there.
          </>
        ),
      };
  }
}

const ANDROID_STEPS: Step[] = [
  {
    glyph: <MoreGlyph orientation="vertical" />,
    position: "top-right",
    text: (
      <>
        In Chrome, tap the <strong>⋮</strong> menu at the top right.
      </>
    ),
  },
  {
    glyph: <MobileInstallGlyph />,
    text: (
      <>
        Tap <strong>Add to Home screen</strong> or <strong>Install app</strong>.
      </>
    ),
  },
  {
    glyph: <HomeScreenGlyph />,
    text: (
      <>
        Tap <strong>Install</strong> or <strong>Add</strong> to finish.
      </>
    ),
  },
];

/** The steps for one phone or tablet, matched to the browser it is using. */
export default function InstallSteps({ device }: { device: Device }) {
  const steps =
    device.platform === "android" ? ANDROID_STEPS : [iosFirstStep(device), ADD_ROW, IOS_FINISH];

  return (
    <Stack component="ol" spacing={2} sx={{ listStyle: "none", m: 0, p: 0 }}>
      {steps.map((step, i) => (
        <Stack key={i} component="li" direction="row" spacing={2} sx={{ alignItems: "center" }}>
          <PhoneHint position={step.position} glyph={step.glyph} />
          <Box>
            <Box sx={(t) => ({ fontWeight: 800, fontSize: "0.85rem", ...accent(t) })}>
              Step {i + 1}
            </Box>
            <Typography sx={{ lineHeight: 1.5, color: "text.primary" }}>{step.text}</Typography>
          </Box>
        </Stack>
      ))}
    </Stack>
  );
}
