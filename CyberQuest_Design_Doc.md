# CyberQuest — Game Design Document

**Project:** CyberQuest — A Gamified Pixel-Art Simulation for Cybersecurity Awareness Training
**Problem Statement:** PRJ_397 — Cybersecurity Awareness Training Platform
**SDG Mapping:** SDG 16 — Peace, Justice and Strong Institutions
**Tech Approach:** HTML5 Canvas + Vanilla JavaScript (no game engine, no build tools)
**Timeline:** 3 days, AI-assisted development, strict step-by-step build

---

## 1. Concept Summary

CyberQuest replaces passive cybersecurity training (slides, PDFs, static quizzes) with an
interactive pixel-art web game. The player free-roams a small 2D "Cyber City" and walks into
themed zones, each representing a real-world cyber threat category. Entering a zone triggers a
**timed reflex challenge** — a fast decision-making mini-game that simulates the pressure of a
real attack, rather than testing static recall.

**Core loop:** Walk → Enter Zone → Timed Challenge → Score → Zone Unlocked → Repeat.

---

## 2. Goals

- Teach recognition of 4 common threat categories through active gameplay, not reading
- Simulate time pressure to mimic real-world decision-making under attack conditions
- Score on both **speed** and **accuracy** to reinforce fast, correct judgment
- Ship a complete, demoable product in 3 days using AI-assisted coding

**Non-goals (out of scope for this build):**
- Multiplayer or backend persistence (local browser state only)
- Full game engine (Phaser/Tiled) — deliberately simplified to Canvas + JS
- Account systems, leaderboards, or cloud saves

---

## 3. Player Experience Flow

```
[Title / Start Screen]
        |
        v
[Cyber City — Free Roam]
        |
        v (walk into a zone)
[Zone Challenge Overlay]
        |
        v
[Timed Reflex Challenge]
   -- correct/wrong judged per stimulus, timer counts down --
        |
        v
[Score Summary for Zone]
        |
        v
[Zone marked CLEARED, visual updates on map]
        |
        v
[Return to Free Roam] --> repeat for remaining zones
        |
        v (all 4 zones cleared)
[Final Summary Screen — total score, weakest category]
```

---

## 4. World Design — "Cyber City"

A small top-down pixel map (roughly 960x540 canvas, expandable) containing **4 fixed zones**,
each a distinct colored building/area the player can walk into.

| Zone | Threat Category | Color (theme) |
|---|---|---|
| The Bank | Phishing | Cyan `#3DE0F0` |
| The Office | Social Engineering | Green `#39FF6A` |
| Server Room | Malware | Pink `#FF2E7E` |
| The Vault | Password Security | Gold `#F5C542` |

- Player is a simple pixel-block sprite (placeholder: colored square/sprite sheet if time allows)
- Movement: arrow keys, 4-directional, fixed speed, canvas-boundary collision
- Each zone is a rectangular collision area on the map; entering it pauses free-roam and opens
  the Challenge Overlay for that zone
- Cleared zones visually change (e.g., outline turns from red/locked to green/cleared, or a
  checkmark icon appears above the building)

---

## 5. Challenge Engine (Shared Core)

All 4 zones reuse **one generic timed-challenge engine**, differing only in the data/content fed
into it. This keeps the build fast and consistent.

**Engine responsibilities:**
- Display a countdown timer (visual bar or numeric, e.g. 30–45 seconds per zone)
- Stream a sequence of "stimuli" one at a time (e.g. an email subject line, a password string,
  a scenario description)
- Accept a binary player judgment per stimulus (two on-screen buttons or key presses, e.g.
  `Report` / `Ignore`, or `Strong` / `Weak`)
- Track correct vs incorrect responses and response speed
- End the round when the timer hits zero or all stimuli are consumed
- Output a score (accuracy % + speed bonus) passed back to the main game state

**Data structure per zone (example):**
```js
{
  zoneId: "bank",
  title: "Phishing Detection",
  timeLimitSeconds: 30,
  choices: ["Report", "Ignore"],
  stimuli: [
    { text: "urgent-paypal-verify@paypa1.com — Your account will be suspended", correct: "Report" },
    { text: "noreply@yourbank.com — Your monthly statement is ready", correct: "Ignore" },
    // ...more items
  ]
}
```

This same shape is reused for all 4 zones — only `title`, `choices`, and `stimuli` change.

---

## 6. Zone Content Specs

### Zone 1 — The Bank (Phishing)
- Stimulus type: short email sender + subject line strings
- Player judges: `Report` (phishing) vs `Ignore` (legitimate)
- ~10-12 stimuli mixing obvious and subtle phishing indicators (misspelled domains, urgency
  language, mismatched sender names)

### Zone 2 — The Office (Social Engineering)
- Stimulus type: short scenario lines (a caller/chat request)
- Player judges: `Suspicious` vs `Legitimate`
- Examples: "IT support calls asking for your password to 'fix an issue'" vs "Manager asks you
  to resend a file you already shared internally"

### Zone 3 — Server Room (Malware)
- Stimulus type: filenames / link previews
- Player judges: `Block` vs `Allow`
- Examples: `invoice_final_final.exe` vs `quarterly_report.pdf`

### Zone 4 — The Vault (Password Security)
- Stimulus type: password strings
- Player judges: `Strong` vs `Weak`
- Examples: `password123` (weak) vs `Tr7#mK9!qLp2` (strong)

---

## 7. Scoring & Progression

- Per zone: `score = (correct answers / total) * 100`, with a speed multiplier/bonus for fast
  correct answers (optional stretch goal)
- Zone considered **cleared** if score ≥ a threshold (e.g. 60%)
- Global state tracks: zones cleared, per-zone score, overall average
- Final summary screen shown after all 4 zones attempted, highlighting the player's weakest
  category (e.g. "You struggled most with: Social Engineering")

---

## 8. Visual & Audio Style

- **Palette:** dark background (`#0B0F1A`), neon accents — green `#39FF6A`, cyan `#3DE0F0`,
  pink `#FF2E7E`, gold `#F5C542` — consistent with the pixel-art/terminal aesthetic
- **Art:** simple pixel-block sprites for player and buildings; placeholder colored rectangles
  are acceptable if hand-drawn/sourced pixel art isn't ready in time
- **Font:** monospace (e.g. `Consolas`/`Courier New`) for HUD/labels to reinforce "terminal"
  feel
- **Audio (optional, stretch):** simple tick sound on timer, success/fail chime per stimulus,
  zone-clear jingle — can be added last if time permits

---

## 9. Technical Architecture

**Stack:** Plain HTML + CSS + vanilla JavaScript, HTML5 Canvas for rendering. No frameworks,
no bundler, no build step — opens directly in a browser.

**File structure:**
```
/cyberquest
  index.html          -- canvas + basic page shell
  /css
    style.css         -- page layout, HUD overlay styling
  /js
    main.js           -- game loop, state manager (roam vs challenge mode)
    player.js          -- player position, movement, rendering
    city.js             -- zone definitions, zone rendering, collision checks
    challengeEngine.js  -- generic timed-challenge logic (shared by all zones)
    zonesData.js         -- the 4 zones' content (stimuli arrays)
    ui.js                 -- HUD, score summary, start/end screens
  /assets
    /sprites            -- player + building images (if used)
    /audio               -- sound effects (optional)
```

**State management:** a simple `gameState` object tracking `mode` (`"roam"` / `"challenge"` /
`"summary"`), `currentZone`, `zoneScores`, `playerPosition` — no external state library needed.

**Persistence:** `localStorage` to save zone completion/scores between sessions (optional —
can be skipped for MVP and added last if time remains).

---

## 10. Build Plan (3 Days)

**Day 1 — Foundation**
1. Canvas setup + render loop
2. Static city background + player sprite
3. Player movement + boundary collision
4. Zone collision detection (entering a zone logs/triggers a placeholder alert)

**Day 2 — Core Gameplay**
5. Challenge overlay screen (UI shell: timer, choice buttons, stimulus display)
6. Challenge engine (timer countdown, judging logic, scoring)
7. Wire Zone 1 (Bank/Phishing) data into the engine end-to-end
8. Wire Zones 2, 3, 4 using the same engine, swapping in their data

**Day 3 — Progression, Polish, Demo Prep**
9. Zone unlock/cleared visual states on the city map
10. Global HUD (zones cleared, running score) + final summary screen
11. Bug fixes, visual polish pass, basic audio if time allows
12. Confirm demo flow works end-to-end; align report/PPT claims with what's actually built

---

## 11. Stretch Goals (only if ahead of schedule)

- Speed-based bonus scoring (faster correct answers = more points)
- A 5th "combined threat" bonus zone unlocked after clearing all 4
- Simple AI-generated end-of-game weak-spot summary (via an LLM API call) as a personalized
  report — ties back to the "AI integration" angle for the project report
- Sound design pass (Howler.js or plain `Audio()` objects)

---

## 12. Alignment with Problem Statement

PRJ_397 asks for a Web Technologies + Gamification solution for cybersecurity awareness
training, mapped to SDG 16. CyberQuest satisfies this by:
- Being fully browser-based (Web Technologies)
- Using core gamification mechanics: scoring, timed challenges, progressive unlocks
  (Gamification)
- Directly improving citizens'/students' ability to recognize threats that undermine digital
  trust and institutional security (SDG 16 alignment)
