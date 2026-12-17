// PROTOTYPE - NOT FOR PRODUCTION
// Question: does a hockey match where each move is a maths question keep a 6-year-old answering?
// Date: 2026-12-15
// Every tuning value lives here, each with value, min, max and step. The game reads them live
// through tune.<name>.
window.CONFIG = {
  seed: 1, // every gameplay random call reads rng(), seeded from this (or ?seed= in the address)
  volume: { value: 0.5, min: 0, max: 1, step: 0.05 },

  // --- The match ---
  possessions: { value: 5, min: 1, max: 12, step: 1 },        // attacks per team before the final buzzer
  overtimePairs: { value: 3, min: 0, max: 6, step: 1 },       // extra attack pairs when tied; then it stays a tie
  defaultLevel: { value: 2, min: 0, max: 4, step: 1 },        // 0 Rookie, 1 Junior, 2 Pro, 3 Star, 4 Legend

  // --- Auto-adjust (questions get harder or easier as he plays) ---
  streakUp: { value: 3, min: 2, max: 6, step: 1 },            // right in a row to go one step harder
  streakDown: { value: 2, min: 1, max: 4, step: 1 },          // wrong in a row to go one step easier
  adjustRange: { value: 2, min: 0, max: 4, step: 1 },         // most steps away from the chosen level

  // --- Odds: right answer / wrong answer ---
  passRight: { value: 0.95, min: 0, max: 1, step: 0.05 },
  passWrong: { value: 0.45, min: 0, max: 1, step: 0.05 },
  dekeRight: { value: 0.9, min: 0, max: 1, step: 0.05 },
  dekeWrong: { value: 0.4, min: 0, max: 1, step: 0.05 },
  pokeRight: { value: 0.6, min: 0, max: 1, step: 0.05 },      // steal the Grinches' puck
  pokeWrong: { value: 0.25, min: 0, max: 1, step: 0.05 },

  // --- Milan in goal (the SAVE move): the Grinch shoots at one of 4 corners, Milan taps one ---
  // Right answer: a red line shows where he aims, from gHintAt seconds into the wind-up, and the
  // puck is slower. Wrong answer: no hint, a quicker shot. The same corner saves (bar a slip); the
  // corner next to it (same row or column) can be a stretch save.
  gWindRight: { value: 2.2, min: 0.5, max: 5, step: 0.1 },      // seconds the Grinch winds up (right answer)
  gWindWrong: { value: 1.4, min: 0.3, max: 5, step: 0.1 },      // ... (wrong answer)
  gHintAt: { value: 0.5, min: 0, max: 3, step: 0.1 },           // seconds into the wind-up before the hint shows
  gFlightRight: { value: 0.9, min: 0.2, max: 2, step: 0.05 },   // seconds the puck takes to the net (right answer)
  gFlightWrong: { value: 0.5, min: 0.2, max: 2, step: 0.05 },
  gSlipRight: { value: 0.05, min: 0, max: 1, step: 0.05 },      // right corner, but it still squeaks in
  gSlipWrong: { value: 0.15, min: 0, max: 1, step: 0.05 },
  gStretchRight: { value: 0.4, min: 0, max: 1, step: 0.05 },    // the corner next to it: stretch save chance
  gStretchWrong: { value: 0.15, min: 0, max: 1, step: 0.05 },

  // --- Milan's shot (logical pixels; the screen is 1280 x 720) ---
  netHalf: { value: 270, min: 150, max: 400, step: 10 },      // half the width of the Grinch net on the shot screen
  // The goalie stands still in the middle; when Milan shoots at one of the 4 corners he dives to a
  // corner. If he picks Milan's corner, the shot can still beat him (better after a right answer,
  // better with curve). Goal chance, no curve: right 0.75 + 0.25 * 0.3 = 0.83; wrong 0.5 + 0.5 * 0.1 = 0.55.
  // Full curve adds 0.25 * 0.3 = 0.08 (right) or 0.5 * 0.3 = 0.15 (wrong).
  keeperReadRight: { value: 0.25, min: 0, max: 1, step: 0.05 },  // chance he dives to Milan's corner after a right answer (0.25 = pure guess)
  keeperReadWrong: { value: 0.5, min: 0, max: 1, step: 0.05 },   // ... after a wrong answer
  beatRight: { value: 0.3, min: 0, max: 1, step: 0.05 },         // he guessed the corner, but the shot still goes in (right answer)
  beatWrong: { value: 0.1, min: 0, max: 1, step: 0.05 },         // ... (wrong answer)
  curveBonus: { value: 0.3, min: 0, max: 1, step: 0.05 },        // full curve adds this to the beat chance
  curveGain: { value: 2.4, min: 0.5, max: 5, step: 0.1 },        // how much a bent swipe counts as curve
  bulgePx: { value: 110, min: 0, max: 250, step: 10 },           // how wide a full-curve puck bows on its way
  diveDelay: { value: 0.08, min: 0, max: 0.4, step: 0.02 },      // seconds after the shot before the goalie moves
  diveTime: { value: 0.3, min: 0.1, max: 1, step: 0.05 },        // seconds his dive takes
  shotFlight: { value: 0.5, min: 0.2, max: 1.5, step: 0.05 },    // seconds from stick to net

  // --- Timing ---
  beat: { value: 0.9, min: 0.3, max: 2, step: 0.05 },          // seconds a skate or pass animation takes
  feedbackTime: { value: 1.3, min: 0.5, max: 4, step: 0.1 },   // seconds "Yes!" / "It's 9" stays before the move
  resultTime: { value: 1.8, min: 0.8, max: 5, step: 0.1 },     // seconds GOAL / SAVE / STOLEN stays up
};
