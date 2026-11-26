# Enhanced Images Staging

Zero AI credits spent during pipeline build.
1. Visually inspect the 3 hero validation renders in `../keyframes/` (`04`, `11`, `13`).
2. Run enhancement using `../enhancement-prompts/<scene>.txt` paired with the matching base keyframe, depth map (`../depth-maps/*_depth.png`), and material mask (`../depth-maps/*_mask.png`).
3. Save approved outputs here using exact scene slugs (`<nn>_<slug>_desktop.png` / `_portrait.png`).
