import { SvgIcon, type SvgIconProps } from "@mui/material";

/**
 * Drawings of the browser buttons people have to find, from FanScout.
 * They use the text color, so they work in light and dark mode.
 */

/** The iPhone and iPad Share button. */
export const ShareGlyph = (props: SvgIconProps) => (
  <SvgIcon viewBox="0 0 24 24" {...props}>
    <path
      d="M12 3.5 8.6 6.9M12 3.5l3.4 3.4M12 3.5v11"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M7 10H5.8A1.8 1.8 0 0 0 4 11.8v7.4A1.8 1.8 0 0 0 5.8 21h12.4a1.8 1.8 0 0 0 1.8-1.8v-7.4A1.8 1.8 0 0 0 18.2 10H17"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </SvgIcon>
);

/** The icon beside "Add to Home Screen" in the iPhone share menu. */
export const AddToHomeGlyph = (props: SvgIconProps) => (
  <SvgIcon viewBox="0 0 24 24" {...props}>
    <rect
      x="3.5"
      y="3.5"
      width="17"
      height="17"
      rx="4.5"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
    />
    <path
      d="M12 8v8M8 12h8"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
    />
  </SvgIcon>
);

/** The icon beside "Install app" in Chrome on Android. */
export const MobileInstallGlyph = (props: SvgIconProps) => (
  <SvgIcon viewBox="0 0 24 24" {...props}>
    <rect
      x="6"
      y="2.5"
      width="12"
      height="19"
      rx="2.4"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
    />
    <path
      d="M12 7v6.4M9.6 11l2.4 2.4L14.4 11"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M10.6 18.6h2.8"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
    />
  </SvgIcon>
);

/** A three dot menu. */
export const MoreGlyph = ({
  orientation = "horizontal",
  ...props
}: SvgIconProps & { orientation?: "horizontal" | "vertical" }) => (
  <SvgIcon viewBox="0 0 24 24" {...props}>
    {orientation === "horizontal" ? (
      <>
        <circle cx="5.5" cy="12" r="1.9" fill="currentColor" />
        <circle cx="12" cy="12" r="1.9" fill="currentColor" />
        <circle cx="18.5" cy="12" r="1.9" fill="currentColor" />
      </>
    ) : (
      <>
        <circle cx="12" cy="5.5" r="1.9" fill="currentColor" />
        <circle cx="12" cy="12" r="1.9" fill="currentColor" />
        <circle cx="12" cy="18.5" r="1.9" fill="currentColor" />
      </>
    )}
  </SvgIcon>
);

/** The new icon sitting on a home screen. */
export const HomeScreenGlyph = (props: SvgIconProps) => (
  <SvgIcon viewBox="0 0 24 24" {...props}>
    <rect
      x="3"
      y="2.5"
      width="18"
      height="19"
      rx="3"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
    />
    <rect x="6" y="5.5" width="5" height="5" rx="1.6" fill="currentColor" />
    <rect
      x="13"
      y="5.5"
      width="5"
      height="5"
      rx="1.6"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
    />
    <rect
      x="6"
      y="12.5"
      width="5"
      height="5"
      rx="1.6"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
    />
    <rect
      x="13"
      y="12.5"
      width="5"
      height="5"
      rx="1.6"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
    />
  </SvgIcon>
);
