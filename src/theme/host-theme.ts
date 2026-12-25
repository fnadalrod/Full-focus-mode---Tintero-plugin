/**
 * The plugin has no theme switch: it follows Tintero. The host injects its own
 * CSS variables (--accent-color, --text-primary, --dark-bg…) into the plugin
 * iframe and our index.css consumes them, so colors already match. What the
 * host does NOT tell us is whether its palette is light or dark, and that
 * decides our own fallbacks (the ones used for vars the host doesn't set).
 *
 * Rather than matching theme *names* (which are user-defined in Tintero), we
 * look at the ink: if the host's text color is dark, the background is light.
 */

export type ResolvedTheme = 'dark' | 'light';

/** Relative luminance (0 = black, 1 = white), or null if unparseable. */
function luminance(color: string): number | null {
    const value = color.trim();
    if (!value) return null;

    let r: number, g: number, b: number;

    const rgb = value.match(/^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/i);
    if (rgb) {
        r = parseFloat(rgb[1]);
        g = parseFloat(rgb[2]);
        b = parseFloat(rgb[3]);
    } else {
        const hex = value.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
        if (!hex) return null;

        const h = hex[1].length === 3
            ? hex[1].split('').map(c => c + c).join('')
            : hex[1];
        r = parseInt(h.slice(0, 2), 16);
        g = parseInt(h.slice(2, 4), 16);
        b = parseInt(h.slice(4, 6), 16);
    }

    return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}

export function resolveHostTheme(): ResolvedTheme {
    const styles = getComputedStyle(document.documentElement);

    // The host's own variables, read before our fallbacks are applied.
    const ink = luminance(styles.getPropertyValue('--text-primary'));
    if (ink !== null) {
        return ink < 0.5 ? 'light' : 'dark';
    }

    const paper = luminance(styles.getPropertyValue('--dark-bg') || styles.getPropertyValue('--bg-color'));
    if (paper !== null) {
        return paper > 0.5 ? 'light' : 'dark';
    }

    return 'dark';
}

/** Sets data-theme on <html> so index.css can pick the matching fallbacks. */
export function applyHostTheme(): ResolvedTheme {
    const theme = resolveHostTheme();
    document.documentElement.dataset.theme = theme;

    return theme;
}
