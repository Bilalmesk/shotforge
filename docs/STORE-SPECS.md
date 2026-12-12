# Store screenshot sizes, verified

Checked against the stores' own documentation on **12 December 2026**. The same data lives in `packages/core/src/specs.ts` with a `source` on every target, and `validateTargets()` re-checks the rules in the test suite.

## Apple - App Store

Source: <https://developer.apple.com/help/app-store-connect/reference/app-information/screenshot-specifications/>

- Up to 10 images per device size, `.jpeg`, `.jpg` or `.png`, **no alpha channel**.
- Required to submit: at least one iPhone with Dynamic Island (medium display), and the 13" iPad size if the app runs on iPadOS.
- If you only supply the largest size, App Store Connect scales down for smaller devices.

Shipped in shotforge:

| Target | Pixels | Notes |
| --- | --- | --- |
| iPhone 6.9" | 1320x2868 | Dynamic Island, large. Apple also accepts 1290x2796 and 1260x2736 |
| iPhone 6.5" | 1284x2778 | Face ID, large. Apple also accepts 1242x2688 |
| iPhone 5.5" | 1242x2208 | Home button, large |
| iPad 13" | 2064x2752 | Required if the app runs on iPad. Apple also accepts 2048x2732 |

Also listed by Apple and not in the default set: 1206x2622 and 1179x2556 (Dynamic Island medium), 1170x2532 / 1125x2436 / 1080x2340 (Face ID medium), 750x1334 (home button medium), 1488x2266 (iPad 11"), and the iPhone Duo sizes - 1398x2034 outer and 2007x2853 inner - which become required in **April 2027** for apps built with the iOS 27.1 SDK.

## Google Play

Source: <https://support.google.com/googleplay/android-developer/answer/9866151>

- 2-8 phone screenshots, PNG or JPEG, up to 8 MB each.
- Each side between **320 and 3840 px**, and the long side no more than **2.3x** the short side.
- 9:16 at 1080x1920 is the resolution Play asks for when it promotes an app, so that is the phone target.
- Large screens (tablets, Chromebooks): 1080-7680 px per side, 16:9 landscape or 9:16 portrait.
- Feature graphic: **1024x500**, JPEG or 24-bit PNG, no alpha, required to publish.
- Taglines should not take more than 20% of the image, and Play asks you to avoid calls to action.

Shipped in shotforge: `play-phone` 1080x1920, `play-tablet-10` 1920x1200, `play-feature-graphic` 1024x500.

## Alpha channels

Both stores reject transparency. JPEG never carries an alpha channel, so it is shotforge's default export format. A PNG produced from a canvas is fully opaque but still contains an alpha channel in the file; if you need PNG, check the file before uploading.
