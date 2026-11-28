---
name: ink-wash-illustrations
description: Create or adapt seeded, hand-drawn SVG illustrations with irregular ink strokes and watercolor washes, including animated web illustrations and requested still, GIF, or video exports. Use for this specific illustration style, not generic image generation.
---

# Ink and wash illustrations

Build small, meaningful scenes from simple vector geometry, using the bundled `assets/sketch.js` or an existing compatible drawing system in the target project. The asset contains seeded random generation, wobbly ink, layered wash, hatching and geometry helpers. It runs in a browser with SVG DOM support; inspect its exports before adapting it. Preserve attribution comments.

1. Research the subject from the material the user authorized. Reduce its purpose to one or two recognizable objects or an action. If uncertain, inspect available descriptions or documentation; do not invent a detailed meaning.
2. Compose a scene within a consistent `240 × 160` SVG viewBox. Use a few large shapes that remain legible at thumbnail size. Draw washes and ink with the existing helpers, using a deterministic seed derived from a stable subject identifier. Add details sparingly. Reuse established colors and existing drawings where appropriate.
3. For an interactive page, animate ink paths using normalized stroke dash offset and fade in washes after the strokes begin. Stagger briefly and cap the stagger. Provide a completed, static version for reduced-motion preferences. Avoid forcing motion when the user requests a still or the context does not benefit from animation.
4. When a still image, GIF, or video is requested, render the actual SVG or browser animation at an appropriate size and capture/export it with suitable tools. Choose format, dimensions, duration and file size for the destination. Inspect the exported artifact, including its first and final frames and loop if applicable; a successful encoder command alone is not visual verification. Do not use a generated image as a substitute for a capture unless requested.
5. Check all scenes construct without errors, inspect representative rendered images at their intended size, and verify motion, reduced motion and responsive layout where relevant. Report checks that could not be performed.

Keep private subject names, descriptions and artwork mappings out of publicly accessible assets. If artwork represents private data on a public site, generate or deliver it only through an authenticated, non-cacheable server response. Do not expose credentials. Respect the target project's deployment and authorization boundaries.
