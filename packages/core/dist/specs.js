const APPLE_SPECS = 'https://developer.apple.com/help/app-store-connect/reference/app-information/screenshot-specifications/';
const PLAY_SPECS = 'https://support.google.com/googleplay/android-developer/answer/9866151';
/**
 * Store targets, checked against the live documentation on 2026-12-12.
 *
 * Apple: up to 10 images per device size, PNG or JPEG, no alpha channel. Only
 * one iPhone size and the iPad size are mandatory, but the sizes below are the
 * ones App Store Connect still accepts and displays per device class.
 *
 * Google Play: 2-8 phone screenshots, PNG or JPEG, <= 8 MB each, each side
 * between 320 and 3840 px, and the long side no more than 2.3x the short side.
 * 1080x1920 is the resolution Play itself asks for when it promotes an app, so
 * that is the phone target.
 */
export const STORE_TARGETS = [
    {
        id: 'appstore-iphone-6.9',
        store: 'appstore',
        label: 'App Store - iPhone 6.9"',
        width: 1320,
        height: 2868,
        device: 'iphone-6.9',
        orientation: 'portrait',
        required: true,
        notes: 'iPhone with Dynamic Island, large display. Apple lists 1320x2868, 1290x2796 and 1260x2736 as accepted; this is the largest.',
        source: APPLE_SPECS,
    },
    {
        id: 'appstore-iphone-6.5',
        store: 'appstore',
        label: 'App Store - iPhone 6.5"',
        width: 1284,
        height: 2778,
        device: 'iphone-6.5',
        orientation: 'portrait',
        notes: 'iPhone with Face ID, large display (1284x2778 or 1242x2688).',
        source: APPLE_SPECS,
    },
    {
        id: 'appstore-iphone-5.5',
        store: 'appstore',
        label: 'App Store - iPhone 5.5"',
        width: 1242,
        height: 2208,
        device: 'iphone-5.5',
        orientation: 'portrait',
        notes: 'iPhone with Home button, large display. Only needed for very old device support.',
        source: APPLE_SPECS,
    },
    {
        id: 'appstore-ipad-13',
        store: 'appstore',
        label: 'App Store - iPad 13"',
        width: 2064,
        height: 2752,
        device: 'ipad-13',
        orientation: 'portrait',
        required: true,
        notes: 'Required if the app runs on iPad. Apple also accepts 2048x2732.',
        source: APPLE_SPECS,
    },
    {
        id: 'play-phone',
        store: 'googleplay',
        label: 'Google Play - phone',
        width: 1080,
        height: 1920,
        device: 'android-phone',
        orientation: 'portrait',
        required: true,
        notes: '9:16 at 1080x1920, the size Play recommends for its promotional formats.',
        source: PLAY_SPECS,
    },
    {
        id: 'play-tablet-10',
        store: 'googleplay',
        label: 'Google Play - 10" tablet',
        width: 1920,
        height: 1200,
        device: 'android-tablet',
        orientation: 'landscape',
        notes: 'Large-screen listing. Play accepts 1080-7680 px per side at 16:9.',
        source: PLAY_SPECS,
    },
    {
        id: 'play-feature-graphic',
        store: 'googleplay',
        label: 'Google Play - feature graphic',
        width: 1024,
        height: 500,
        device: 'feature-graphic',
        orientation: 'landscape',
        required: true,
        notes: 'Required to publish a Play listing. 24-bit PNG or JPEG, no alpha.',
        source: PLAY_SPECS,
    },
    {
        id: 'preview-phone',
        store: 'universal',
        label: 'Preview - phone',
        width: 1080,
        height: 1920,
        device: 'android-phone',
        orientation: 'portrait',
        notes: 'Same geometry as the Play phone target, used for the site gallery and share previews.',
        source: 'Shotforge',
    },
];
export const TARGETS_BY_ID = Object.fromEntries(STORE_TARGETS.map((t) => [t.id, t]));
export const DEVICES = {
    'iphone-6.9': {
        key: 'iphone-6.9',
        name: 'iPhone 17 Pro Max (6.9")',
        aspect: 1320 / 2868,
        radius: 0.155,
        bezel: 0.0125,
        screenRadius: 0.13,
        island: 'dynamic',
        buttons: true,
        source: APPLE_SPECS,
    },
    'iphone-6.5': {
        key: 'iphone-6.5',
        name: 'iPhone 11 Pro Max (6.5")',
        aspect: 1242 / 2688,
        radius: 0.155,
        bezel: 0.019,
        screenRadius: 0.13,
        island: 'none',
        buttons: true,
        source: APPLE_SPECS,
    },
    'iphone-5.5': {
        key: 'iphone-5.5',
        name: 'iPhone 8 Plus (5.5")',
        aspect: 1242 / 2208,
        radius: 0.1,
        bezel: 0.045,
        screenRadius: 0.02,
        island: 'none',
        buttons: true,
        source: APPLE_SPECS,
    },
    'ipad-13': {
        key: 'ipad-13',
        name: 'iPad Pro 13"',
        aspect: 2064 / 2752,
        radius: 0.055,
        bezel: 0.022,
        screenRadius: 0.045,
        island: 'none',
        buttons: false,
        source: APPLE_SPECS,
    },
    'android-phone': {
        key: 'android-phone',
        name: 'Pixel-style Android phone',
        aspect: 1080 / 2400,
        radius: 0.11,
        bezel: 0.014,
        screenRadius: 0.095,
        island: 'punch',
        buttons: true,
        source: PLAY_SPECS,
    },
    'android-tablet': {
        key: 'android-tablet',
        name: 'Android tablet',
        aspect: 1600 / 2560,
        radius: 0.045,
        bezel: 0.022,
        screenRadius: 0.035,
        island: 'none',
        buttons: false,
        source: PLAY_SPECS,
    },
    'feature-graphic': {
        key: 'feature-graphic',
        name: 'Feature graphic',
        aspect: 1,
        radius: 0,
        bezel: 0,
        screenRadius: 0,
        island: 'none',
        buttons: false,
        source: PLAY_SPECS,
    },
};
/** Cheap guard rails so a new target cannot silently break a store rule. */
export function validateTargets(targets = STORE_TARGETS) {
    const issues = [];
    for (const t of targets) {
        const long = Math.max(t.width, t.height);
        const short = Math.min(t.width, t.height);
        if (t.store === 'googleplay') {
            if (short < 320)
                issues.push({ targetId: t.id, problem: 'short side under 320px' });
            if (long > 3840)
                issues.push({ targetId: t.id, problem: 'long side over 3840px' });
            if (t.id !== 'play-feature-graphic' && long / short > 2.3) {
                issues.push({ targetId: t.id, problem: 'aspect ratio over 2.3:1' });
            }
        }
        if (t.store === 'appstore' && (t.orientation === 'portrait' ? t.height < t.width : t.width < t.height)) {
            issues.push({ targetId: t.id, problem: 'orientation does not match dimensions' });
        }
    }
    return issues;
}
//# sourceMappingURL=specs.js.map