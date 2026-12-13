# Kinetic design

Kinetic opens in dark mode. The workspace combines warm charcoal, limestone text, and a soft brass action color. The light theme uses parchment, ink, and darker bronze so the hierarchy remains readable in a brighter room. The photographic Form Lab feature stays dark in both themes. Forms, navigation, the timer, and the movement viewer all use theme-specific roles for backgrounds, text, borders, and selections.

| Role | Dark | Light |
| --- | --- | --- |
| Workspace | #171816 | #F5F1E9 |
| Main text | #F1EEE4 | #25241D |
| Main action | #E1CA95 | #60441F |
| Rules and separators | #383A31 | #DDD5C6 |

**Bodoni Moda** provides the upright and italic display styles. **Manrope** serves controls, measurements, labels, and longer text. Both families are self-hosted. Appearance uses native radios for Light, System, and Dark. It persists on this device, synchronizes across tabs, follows a changing OS preference in System mode, and applies before the app renders. Reduced-motion preferences suppress the theme selector animation. Switching themes adjusts the Three.js stage materials without restarting the current animation.

## References

- Study compact controls and a moving selection indicator in [React Bits Rubber Segment](https://reactbits.dev/micro/rubber-segment) and [Kokonut UI Split Nav](https://kokonutui.com/docs/navigation/morphic-navbar). Kinetic uses its own styles and accessible radio semantics.
- Reference structured work areas and heading hierarchy in [Watermelon UI's dashboards](https://ui.watermelon.sh/dashboards). Keep Form Lab, movements, and the workout schedule visually distinct by purpose.
- Follow [Linear's theme redesign](https://linear.app/now/how-we-redesigned-the-linear-ui) for keeping interface chrome quieter than content, and [Radix Colors](https://www.radix-ui.com/colors/docs/palette-composition/understanding-the-scale) for assigning colors by interface role. [WHOOP's palette guidelines](https://developer.whoop.com/assets/files/WHOOP%20-%20Brand%20%26%20Design%20Guidelines-bdea3554e94b4ea09e68695b1e8dc8e7.pdf#page=4) provided a fitness-specific reference for dark neutral surfaces with disciplined accents.
- Use [Anime.js](https://animejs.com/documentation/animation) for the 3D orbit transition. Movement playback and camera changes stay in the movement viewer.

The overview photo is an original illustrative raster made with the built-in ImageGen tool and compressed locally to WebP. The exercise figure and equipment use authored Three.js geometry.

## Photo prompt

Use case: photorealistic-natural. Asset type: edge-to-edge editorial strength-training photograph for a web dashboard, wide landscape 3:2. Scene: quiet utilitarian strength gym, black equipment, chalky light gray concrete and dark iron, afternoon sidelight from a high industrial window. Subject: athletic adult woman with dark hair tied back, charcoal cotton training top and shorts, leaning slightly forward on a flat bench in between sets, inspecting or adjusting a modest pair of matte-black dumbbells placed at her feet. Three-quarter profile, natural and unposed. Subject on right-center with her upper body and hands fully within the crop, left third has darker out-of-focus gym interior. Cropping mid-shin is fine. Camera at low seated chest height, understated sports photojournalism, shot on 35mm with honest visible natural grain and slight motion softness, gray-scale black and white print tone, charcoal blacks and silvery highlights. Avoid blown highlights, faux neon, giant muscles, bodybuilder posing, commercial stock photo smiles, futuristic details, logos, type, watermarks, artificial HDR, and fog. Keep joints and fingers anatomically plausible.
