export const COPYRIGHT_START_YEAR = 2025;

/** "2025" in the start year, "2025–<year>" afterwards. */
export function copyrightYears(startYear = COPYRIGHT_START_YEAR, currentYear = new Date().getFullYear()) {
    return currentYear > startYear ? `${startYear}–${currentYear}` : String(startYear);
}
