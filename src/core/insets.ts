// How much room to leave for the status bar and the home bar.

export interface Room { top: number; bottom: number }

/** Taller than any status bar (62), and shorter than the smallest one with a home bar's 34 on top (44 + 34). */
const STATUS_BAR_MAX = 70;

/**
 * What is still to be padded, given what the phone reports (`env`) and what it already took off the page.
 * From the home screen, iOS can lay the page out short of the screen while still reporting the full
 * insets (WebKit bugs 301108 and 313800), so padding by the report alone counts them twice.
 */
export function roomLeft(env: Room, screenHeight: number, pageHeight: number, installed: boolean): Room {
  const taken = Math.round(screenHeight - pageHeight);
  if (!installed || taken <= 1) return env;
  if (env.top > 0) {
    // The page starts below the status bar first; anything more came off the bottom.
    return { top: Math.max(0, env.top - taken), bottom: Math.max(0, env.bottom - Math.max(0, taken - env.top)) };
  }
  return { top: 0, bottom: taken > STATUS_BAR_MAX ? 0 : env.bottom };
}
