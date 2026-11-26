# Google Flow Architectural Video Generation Runbook — Elevate Sector 59

Every scene below uses verified Blender Cycles keyframes (`1280x720`, 16:9) saved in `CINEMATIC_GENERATION/keyframes/`.
Use **Google Flow -> Frames to Video** within your existing **Google AI Pro** subscription (do not purchase extra credits).

## Minimal 3-Step Workflow per Scene
1. Open Google Flow -> New Project -> **Frames to Video** -> Set **Aspect Ratio: 16:9**, **Outputs per prompt: 1**, **Quality / Model: Veo 3.1 / Veo 2 Frames-to-Video**.
2. Upload **Start Frame** (`<nn>_<slug>_start.png`) + **End Frame** (`<nn>_<slug>_end.png`) and paste the matching `.txt` prompt from `CINEMATIC_GENERATION/prompts/`.
3. Download the generated MP4 to `CINEMATIC_GENERATION/raw_clips/<nn>_<slug>.mp4`, then run:
   ```bash
   npm run pipeline:cinematic:ingest
   ```
   This automatically audits start/end structural frame consistency, rejects drifting clips, encodes optimized MP4/WebM + WebP posters & frame sequences, and updates `CINEMATIC_MANIFEST.json`.

---

### Scene 01 — Gurugram Aerial Introduction (`morning`)
- **Upload Start:** `CINEMATIC_GENERATION/keyframes/01_gurugram_aerial_intro_start.png`
- **Upload End:** `CINEMATIC_GENERATION/keyframes/01_gurugram_aerial_intro_end.png`
- **Save Download As:** `CINEMATIC_GENERATION/raw_clips/01_gurugram_aerial_intro.mp4`
- **Prompt:**
  > Architectural aerial documentary footage gliding smoothly from the start keyframe to the end keyframe over Gurugram Sector 59, India. Preserve exact Copernicus DEM terrain relief, Aravalli green ridges, muted champagne Rapid Metro corridor alignment, and low-rise urban massing without inventing signage, skyscrapers, or text overlays. Crisp morning haze, natural golden sun shafts from ESE, photorealistic atmospheric perspective, 24fps cinema lens stability.

### Scene 02 — Sector 59 Descent (`morning`)
- **Upload Start:** `CINEMATIC_GENERATION/keyframes/02_sector59_descent_start.png`
- **Upload End:** `CINEMATIC_GENERATION/keyframes/02_sector59_descent_end.png`
- **Save Download As:** `CINEMATIC_GENERATION/raw_clips/02_sector59_descent.mp4`
- **Prompt:**
  > Photorealistic architectural drone descent matching the exact start and end camera frames over Sector 59, Gurugram. Maintain faithful urban block geometry, road grid proportions, and the five-tower Conscient Hines Elevate envelope emerging ahead at the end of the corridor. No invented logos or synthetic street signs; authentic warm limestone, tarmac, soft dusty-gold northern Indian morning sunlight and natural shadows.

### Scene 03 — Elevate Exterior Approach (`afternoon`)
- **Upload Start:** `CINEMATIC_GENERATION/keyframes/03_elevate_exterior_approach_start.png`
- **Upload End:** `CINEMATIC_GENERATION/keyframes/03_elevate_exterior_approach_end.png`
- **Save Download As:** `CINEMATIC_GENERATION/raw_clips/03_elevate_exterior_approach.mp4`
- **Prompt:**
  > Architectural visualization film moving smoothly between the start and end keyframes toward Conscient Hines Elevate's northern approach road. Strictly preserve the Ricardo Bofill Taller de Arquitectura ivory plaster colonnaded grid facade, stepped H-wing setbacks, bronze UPVC glazing proportions, palm avenue, and elliptical stone rotonda. Clear North Indian afternoon daylight, crisp shadow geometry across 60m frontage and podium terrace.

### Scene 04 — Five-Tower Reveal (`afternoon`)
- **Upload Start:** `CINEMATIC_GENERATION/keyframes/04_five_tower_reveal_start.png`
- **Upload End:** `CINEMATIC_GENERATION/keyframes/04_five_tower_reveal_end.png`
- **Save Download As:** `CINEMATIC_GENERATION/raw_clips/04_five_tower_reveal.mp4`
- **Prompt:**
  > Monumental architectural showcase pull-up smoothly bridging start and end frames around Conscient Hines Elevate's five residential towers. Keep exact tower spacing, recessed glass loggias, vertical GRC perforated Jaali screens, L-shaped 1.8m cantilevered glass balconies, and stepped dual-height crowns unchanged. Refined editorial tone, warm travertine stone podium, azure sky reflection in glass railings, no invented towers or altered skylines.

### Scene 05 — Central Water Spine (`afternoon`)
- **Upload Start:** `CINEMATIC_GENERATION/keyframes/05_central_water_spine_start.png`
- **Upload End:** `CINEMATIC_GENERATION/keyframes/05_central_water_spine_end.png`
- **Save Download As:** `CINEMATIC_GENERATION/raw_clips/05_central_water_spine.mp4`
- **Prompt:**
  > Architectural steady-cam walkthrough between the start and end keyframes along the vehicle-free Central Water Spine of Elevate Sector 59. Preserve the limestone arcade piers flanking left and right, tranquil turquoise reflecting channel ripples catching soft sunlight, flanking date palms, and twin-wing Tower C rising symmetrically ahead at the end of the axial axis. Photorealistic architectural stone textures, calm breeze over palms and pool water, zero distortion of building mullions.

### Scene 06 — Landscaped Amenities (`afternoon`)
- **Upload Start:** `CINEMATIC_GENERATION/keyframes/06_landscaped_amenities_start.png`
- **Upload End:** `CINEMATIC_GENERATION/keyframes/06_landscaped_amenities_end.png`
- **Save Download As:** `CINEMATIC_GENERATION/raw_clips/06_landscaped_amenities.mp4`
- **Prompt:**
  > Quiet luxury resort-style architectural cinematography tracking smoothly from the start colonnade angle to the end Active Club pool courtyard view. Maintain faithful travertine double-height columns, glazed fitness pavilion roof deck, stepped emerald lawn berms, mature palms, and surrounding ivory H-wing facades. Subtle water shimmer, warm stone bounce lighting, natural foliage sway without hallucinated umbrellas or signage.

### Scene 07 — Apartment Entrance (Type 3C) (`morning`)
- **Upload Start:** `CINEMATIC_GENERATION/keyframes/07_apartment_entrance_start.png`
- **Upload End:** `CINEMATIC_GENERATION/keyframes/07_apartment_entrance_end.png`
- **Save Download As:** `CINEMATIC_GENERATION/raw_clips/07_apartment_entrance.mp4`
- **Prompt:**
  > Human eye-level (1.58m) interior architectural walkthrough gliding cleanly forward from the Type 3C marble foyer to the central dining and living axis. Strictly maintain the Botticino marble flooring, matte ivory plaster walls, linear ceiling gypsum cove tray with soft warm indirect LED strip, open kitchen portal on left, walnut doorway frames, and balanced dining table geometry. Crisp morning natural light diffusing through sheer balcony drapes ahead.

### Scene 08 — Living Room Walkthrough (`afternoon`)
- **Upload Start:** `CINEMATIC_GENERATION/keyframes/08_living_room_walkthrough_start.png`
- **Upload End:** `CINEMATIC_GENERATION/keyframes/08_living_room_walkthrough_end.png`
- **Save Download As:** `CINEMATIC_GENERATION/raw_clips/08_living_room_walkthrough.mp4`
- **Prompt:**
  > Photorealistic eye-level interior steadicam motion seamlessly interpolating start and end compositions of the Elevate Type 3C living room. Preserve the L-shaped oatmeal boucle sectional sofa with sage throw pillows, low travertine coffee table with art book and ceramic vessel, marble-topped walnut media credenza with thin dark OLED display, linear chandelier, and side-gathered linen sheer drapes framing North sliders. Subtle afternoon sun reflections on brushed bronze mullions and timber legs.

### Scene 09 — Kitchen Reveal (`morning`)
- **Upload Start:** `CINEMATIC_GENERATION/keyframes/09_kitchen_reveal_start.png`
- **Upload End:** `CINEMATIC_GENERATION/keyframes/09_kitchen_reveal_end.png`
- **Save Download As:** `CINEMATIC_GENERATION/raw_clips/09_kitchen_reveal.mp4`
- **Prompt:**
  > Clean eye-level architectural kitchen reveal gliding straight through the kitchen portal along exact start and end compositions. Strictly preserve parallel taupe-lacquered base and overhead cabinetry, pale Calacatta quartz countertops, dark brushed induction hob and chimney hood on the left return, double refrigerator recess, honed slate flooring, and glazed door opening onto the utility balcony ahead. Bright natural daylight pouring from the utility terrace.

### Scene 10 — Master Bedroom (`sunset`)
- **Upload Start:** `CINEMATIC_GENERATION/keyframes/10_master_bedroom_start.png`
- **Upload End:** `CINEMATIC_GENERATION/keyframes/10_master_bedroom_end.png`
- **Save Download As:** `CINEMATIC_GENERATION/raw_clips/10_master_bedroom.mp4`
- **Prompt:**
  > Serene sunset interior walkthrough between start and end master bedroom frames inside Type 3C. Keep exact European oak flooring, upholstered king bed backed flush against East wall with sage knit throw, twin walnut nightstands with warm glowing brass ceramic lamps, low walnut dresser beneath West window, side-draped sheer curtains, and dual North-West glazing geometry unchanged. Golden 17:40 sunset light grazing pillow pleats and warm cove recess.

### Scene 11 — Family Lounge / Study (`afternoon`)
- **Upload Start:** `CINEMATIC_GENERATION/keyframes/11_lounge_start.png`
- **Upload End:** `CINEMATIC_GENERATION/keyframes/11_lounge_end.png`
- **Save Download As:** `CINEMATIC_GENERATION/raw_clips/11_lounge.mp4`
- **Prompt:**
  > Calm architectural interior push-in connecting the central living portal to the compact 9'5" x 8'0" Type 3C Family Lounge. Preserve exact proportions of the compact oatmeal two-seater loveseat, slender walnut and bronze study credenza, dropped ceiling cove perimeter, and corner double glazing looking out to North-East balcony greenery. Natural soft indoor-outdoor brightness balance without adding extra chairs or bookshelves.

### Scene 12 — Floor-Specific Balcony Reveal (`sunset`)
- **Upload Start:** `CINEMATIC_GENERATION/keyframes/12_balcony_reveal_start.png`
- **Upload End:** `CINEMATIC_GENERATION/keyframes/12_balcony_reveal_end.png`
- **Save Download As:** `CINEMATIC_GENERATION/raw_clips/12_balcony_reveal.mp4`
- **Prompt:**
  > Seamless architectural step-out transition beginning inside the glazed North sliders of Type 3C and arriving atop the 18th-floor elevated terrace facing Elevate's inner courtyard and Sector 59 horizon. Strictly maintain bronze glazing transoms, 1800mm wide timber balcony decking, terrazzo palm planters, glass balustrade handrail height (1200mm), flanking ivory RBTA facade piers, and courtyard turquoise pools below. Golden sunset reflections on balustrade glass; do not invent iconic city skylines.

### Scene 13 — Evening Exterior Twilight (`twilight`)
- **Upload Start:** `CINEMATIC_GENERATION/keyframes/13_evening_exterior_start.png`
- **Upload End:** `CINEMATIC_GENERATION/keyframes/13_evening_exterior_end.png`
- **Save Download As:** `CINEMATIC_GENERATION/raw_clips/13_evening_exterior.mp4`
- **Prompt:**
  > Architectural blue-hour exterior twilight ascent pulling gracefully back from Elevate Sector 59's warmly lit courtyard promenade toward an elevated wide shot of all five towers. Maintain faithful ivory facade pilasters, travertine colonnade uplighting, soft glowing recessed residential glass bays in 2700K amber warmth, reflecting pool shimmer, and surrounding low Sector 59 massing against deep indigo twilight sky. Calm luxury film finish, zero lens-flare clutter, no fabricated signage.
