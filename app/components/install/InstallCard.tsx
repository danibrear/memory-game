import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import { Box, Button, IconButton, Typography } from "@mui/material";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router";
import Logo from "~/components/Logo";
import { DISPLAY_FONT } from "~/theme";
import { getStoredValue, setStoredValue } from "~/utils/storage";
import { useInstallPrompt } from "~/utils/useInstallPrompt";

const DISMISS_KEY = "install-card-dismissed-at";
/** Closing the card means "not now", so it comes back after two weeks. */
const DISMISS_MS = 14 * 24 * 60 * 60 * 1000;

/** Home page nudge to add the games to a phone or tablet's home screen. */
export default function InstallCard() {
  const navigate = useNavigate();
  const { device, isInstalled, canPrompt, promptInstall } = useInstallPrompt();
  const [dismissed, setDismissed] = useState(true);

  useEffect(() => {
    setDismissed(Date.now() - Number(getStoredValue(DISMISS_KEY) ?? 0) < DISMISS_MS);
  }, []);

  if (!device || device.platform === "desktop" || isInstalled || dismissed) return null;

  const dismiss = () => {
    setStoredValue(DISMISS_KEY, String(Date.now()));
    setDismissed(true);
  };

  const install = async () => {
    if (!canPrompt) {
      navigate("/install");
      return;
    }
    const outcome = await promptInstall();
    if (outcome === "unavailable") navigate("/install");
    else dismiss();
  };

  return (
    <Box
      component="section"
      aria-label="Add to your home screen"
      sx={(t) => ({
        position: "relative",
        display: "flex",
        alignItems: "center",
        gap: 1.75,
        p: 2,
        pr: 5.5,
        mb: { xs: 4, md: 5 },
        borderRadius: "20px",
        bgcolor: "#f3effe",
        ...t.applyStyles("dark", { bgcolor: "#251e47" }),
      })}>
      <Logo size={56} />
      <Box sx={{ minWidth: 0 }}>
        <Typography
          component="h2"
          sx={{ fontFamily: DISPLAY_FONT, fontWeight: 600, fontSize: "1.15rem", lineHeight: 1.2 }}>
          Play from your home screen
        </Typography>
        <Typography sx={{ fontSize: "0.9rem", color: "text.secondary", mt: 0.25, mb: 1.25 }}>
          Give the games their own icon, like an app.
        </Typography>
        <Button
          onClick={install}
          sx={{
            textTransform: "none",
            fontFamily: DISPLAY_FONT,
            fontWeight: 600,
            fontSize: "1rem",
            minHeight: 44,
            px: 2.25,
            borderRadius: "14px",
            color: "white",
            background: "linear-gradient(180deg, #8b5cf6 0%, #6d28d9 100%)",
            boxShadow: "0 4px 0 #3b0764",
            "&:active": { transform: "translateY(3px)", boxShadow: "0 1px 0 #3b0764" },
          }}>
          {canPrompt ? "Add the icon" : "Show me how"}
        </Button>
      </Box>
      <IconButton
        aria-label="Not now"
        onClick={dismiss}
        sx={{ position: "absolute", top: 4, right: 4, width: 44, height: 44 }}>
        <CloseRoundedIcon fontSize="small" />
      </IconButton>
    </Box>
  );
}
