import type { FontId } from '../../../core/src/fonts';
import grotesk from '@fontsource/space-grotesk/files/space-grotesk-latin-700-normal.woff?url';
import mono from '@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-600-normal.woff?url';
import condensed from '@fontsource/barlow-condensed/files/barlow-condensed-latin-700-normal.woff?url';
import bungee from '@fontsource/bungee/files/bungee-latin-400-normal.woff?url';
import lobster from '@fontsource/lobster/files/lobster-latin-400-normal.woff?url';
import fredoka from '@fontsource/fredoka/files/fredoka-latin-700-normal.woff?url';
import bree from '@fontsource/bree-serif/files/bree-serif-latin-400-normal.woff?url';
import stencil from '@fontsource/black-ops-one/files/black-ops-one-latin-400-normal.woff?url';
// Use the same local file for the picker and the printable outline.
export const fontUrls: Record<FontId, string> = { grotesk, mono, condensed, bungee, lobster, fredoka, bree, stencil };
