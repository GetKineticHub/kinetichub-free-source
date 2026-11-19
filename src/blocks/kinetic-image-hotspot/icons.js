/**
 * Kinetic Image Hotspot - Marker Icons
 *
 * The Icon marker's whitelist: twelve solid glyphs on a 24px grid, each one
 * compound path filled with currentColor (even-odd, so holes are cut out of
 * it), drawn for this block -- no icon library, font or runtime, and no
 * author-supplied SVG. A stored icon name that is not a key here falls back
 * to the default, so nothing else can ever be printed.
 *
 * Chosen to cover the places hotspots are used: maps and venues, property,
 * retail, highlights, wellness, tourism, food, hospitality, transport,
 * nature, technology and engineering. Solid shapes, because the smallest
 * marker draws a glyph about 13px across, where outlines thin out.
 *
 * Mirrors kinetichub_hs_icons() in render.php, path for path; change both
 * together. The first entry is the default.
 */
export const MARKER_ICONS = {
    pin: 'M12 22.6C12 22.6 4.4 15.7 4.4 9.7A7.6 7.6 0 0 1 19.6 9.7C19.6 15.7 12 22.6 12 22.6ZM12 6.8A2.9 2.9 0 1 0 12 12.6A2.9 2.9 0 1 0 12 6.8Z',
    home: 'M12 2.6L1.8 11.4H4.6V21.2H9.8V15.4H14.2V21.2H19.4V11.4H22.2Z',
    tag: 'M2.8 4.2A1.4 1.4 0 0 1 4.2 2.8H11.2L21.6 13.2L13.2 21.6L2.8 11.2ZM7.6 5.5A2.1 2.1 0 1 0 7.6 9.7A2.1 2.1 0 1 0 7.6 5.5Z',
    star: 'M12 2.5L14.59 9.34L21.89 9.69L16.18 14.26L18.11 21.31L12 17.3L5.89 21.31L7.82 14.26L2.11 9.69L9.41 9.34Z',
    heart: 'M12 21.2C12 21.2 2.2 15.2 2.2 8.7A5.2 5.2 0 0 1 12 6.2A5.2 5.2 0 0 1 21.8 8.7C21.8 15.2 12 21.2 12 21.2Z',
    camera: 'M2.2 8.6A2.1 2.1 0 0 1 4.3 6.5H7.4L9 3.8H15L16.6 6.5H19.7A2.1 2.1 0 0 1 21.8 8.6V18.1A2.1 2.1 0 0 1 19.7 20.2H4.3A2.1 2.1 0 0 1 2.2 18.1ZM12 8.7A4.6 4.6 0 1 0 12 17.9A4.6 4.6 0 1 0 12 8.7ZM12 10.8A2.5 2.5 0 1 0 12 15.8A2.5 2.5 0 1 0 12 10.8Z',
    food: 'M3.8 2.4H5.6V8.1H6.9V2.4H8.7V8.1H10V2.4H11.8V9A3.6 3.6 0 0 1 8.8 12.6V21.6H6.8V12.6A3.6 3.6 0 0 1 3.8 9ZM19.6 2.4C16.6 3.1 14.6 6.7 14.6 11.1V14.6H17.2V21.6H19.6Z',
    bed: 'M1.8 4.6H4.4V13.4H22.2V20.2H19.6V17.8H4.4V20.2H1.8ZM5.6 10.3A2 2 0 0 1 7.6 8.3H8.1A2 2 0 0 1 10.1 10.3V12.2H5.6ZM11.4 8.3H18.6A3.6 3.6 0 0 1 22.2 11.9V12.2H11.4Z',
    car: 'M4.2 10.6L5.9 6.1A2.2 2.2 0 0 1 8 4.6H16A2.2 2.2 0 0 1 18.1 6.1L19.8 10.6A2.3 2.3 0 0 1 21.8 12.9V18H19.8V19.7A1.5 1.5 0 0 1 16.8 19.7V18H7.2V19.7A1.5 1.5 0 0 1 4.2 19.7V18H2.2V12.9A2.3 2.3 0 0 1 4.2 10.6ZM6.6 10.4L7.7 7.3A1 1 0 0 1 8.6 6.7H15.4A1 1 0 0 1 16.3 7.3L17.4 10.4ZM6.4 12.8A1.5 1.5 0 1 0 6.4 15.8A1.5 1.5 0 1 0 6.4 12.8ZM17.6 12.8A1.5 1.5 0 1 0 17.6 15.8A1.5 1.5 0 1 0 17.6 12.8Z',
    leaf: 'M21 2.8C11.2 2.8 4.2 7.5 4.2 14.6C4.2 16.4 4.8 18 5.8 19.2L3.4 21.6L4.8 23L7.2 20.6C8.5 21.6 10.2 22.1 12 22.1C18.6 22.1 21 14.6 21 2.8ZM7.9 18.3C10.3 14.4 13 11.4 17 8.6L18 10C14.2 12.7 11.6 15.5 9.4 19.2Z',
    bolt: 'M14 1.6L4.2 13.6H10.9L9.6 22.4L19.8 10H13.1Z',
    gear: 'M8.71 5.37L9.74 2.05L14.26 2.05L15.29 5.37L14.37 4.99L17.44 3.37L20.63 6.56L19.01 9.63L18.63 8.71L21.95 9.74L21.95 14.26L18.63 15.29L19.01 14.37L20.63 17.44L17.44 20.63L14.37 19.01L15.29 18.63L14.26 21.95L9.74 21.95L8.71 18.63L9.63 19.01L6.56 20.63L3.37 17.44L4.99 14.37L5.37 15.29L2.05 14.26L2.05 9.74L5.37 8.71L4.99 9.63L3.37 6.56L6.56 3.37L9.63 4.99ZM12 8.7A3.3 3.3 0 1 0 12 15.3A3.3 3.3 0 1 0 12 8.7Z',
};

export const ICON_NAMES = Object.keys(MARKER_ICONS);
export const DEFAULT_MARKER_ICON = ICON_NAMES[0];
