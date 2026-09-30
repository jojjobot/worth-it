/**
 * Where the hook's writing may go on a 1080x1920 Short. YouTube draws its own buttons over
 * the video: a bar along the top (about the first 150 px), the like/comment/share column
 * down the right of the lower half, and the title and channel along the bottom. The hook's
 * writing stays in the upper third, below that top bar.
 */
export const SAFE = { top: 190, side: 70, upperThird: 250 }

/** A hard dark edge round white writing, so it reads over a bright planet as well as the sky. */
export const OUTLINE = '0 0 3px rgba(0,0,0,0.9), 0 4px 18px rgba(0,0,0,0.75)'

export const HOOK_FONT = '"Segoe UI", "Helvetica Neue", Arial, sans-serif'
