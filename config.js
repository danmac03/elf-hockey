// PROTOTYPE - NOT FOR PRODUCTION
// Question: does a hockey match where each move is a maths question keep a 6-year-old answering?
// Date: 2026-12-15
// Every tuning value lives here, each with value, min, max and step. The game reads them live
// through tune.<name>.
window.CONFIG = {
  seed: 1, // every gameplay random call reads rng(), seeded from this (or ?seed= in the address)
  volume: { value: 0.5, min: 0, max: 1, step: 0.05 },
  musicVolume: { value: 0.25, min: 0, max: 1, step: 0.05 },   // the elves' tune, under the sound effects
  musicDuck: { value: 0.3, min: 0, max: 1, step: 0.05 },      // music level (share) while a question is read aloud
  musicTempo: { value: 150, min: 100, max: 200, step: 5 },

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
  // Grinch goals per attack at 70% right is about (0.7*0.4+0.3*0.75) * (0.7*0.3+0.3*0.7) = 0.21,
  // so about 1 Grinch goal a match: a little tension, and Milan still usually wins.
  pokeRight: { value: 0.6, min: 0, max: 1, step: 0.05 },      // steal the Grinches' puck
  pokeWrong: { value: 0.25, min: 0, max: 1, step: 0.05 },
  saveRight: { value: 0.7, min: 0, max: 1, step: 0.05 },      // Rodrigo stops the Grinch shot
  saveWrong: { value: 0.3, min: 0, max: 1, step: 0.05 },

  // --- Milan's shot (logical pixels; the screen is 1280 x 720) ---
  netHalf: { value: 270, min: 150, max: 400, step: 10 },      // half the width of the Grinch net on the shot screen
  goalieReachRight: { value: 62, min: 20, max: 200, step: 2 }, // dizzy goalie: how far his pads stop a puck
  goalieReachWrong: { value: 105, min: 20, max: 250, step: 5 },
  goalieSpeedRight: { value: 0.55, min: 0, max: 3, step: 0.05 }, // side-to-side sways per second
  goalieSpeedWrong: { value: 1.0, min: 0, max: 3, step: 0.05 },
  goalieReactWrong: { value: 0.45, min: 0, max: 1, step: 0.05 }, // share of the way he slides toward the shot (quick goalie)
  shotFlight: { value: 0.45, min: 0.2, max: 1.5, step: 0.05 },  // seconds from stick to net
  tutorialShots: { value: 1, min: 0, max: 5, step: 1 },        // first shots after opening the game show the hand

  // --- Timing ---
  beat: { value: 0.9, min: 0.3, max: 2, step: 0.05 },          // seconds a skate or pass animation takes
  feedbackTime: { value: 1.3, min: 0.5, max: 4, step: 0.1 },   // seconds "Yes!" / "It's 9" stays before the move
  resultTime: { value: 1.8, min: 0.8, max: 5, step: 0.1 },     // seconds GOAL / SAVE / STOLEN stays up
};
