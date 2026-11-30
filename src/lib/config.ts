// Frontend settings (SPEC §8.9). Model IDs and prompts are not here: they live in the Worker.

/** Max characters sent in one request. Keep below the Worker's MAX_TEXT_CHARS (160 000). */
export const CHUNK_CHARS = 120_000;

/** How long the browser waits for one API response, including the Worker's retry. */
export const REQUEST_TIMEOUT_MS = 60_000;

/** The Worker rejects longer file names (request schema). */
export const MAX_FILE_NAME_CHARS = 200;
