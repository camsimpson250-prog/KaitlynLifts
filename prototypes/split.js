// Kaitlyn's workout split (from her 7/28 plan). Edit freely.
// name shows on the workout buttons; tag tells apart two workouts with the same name; when is its usual day.
// Each exercise: [id, name, sets, focus]. The same id on different days shares history and progress.
window.SPLIT = {
  mon: { name: 'Push', when: 'Monday', ex: [
    ['incline-db-press', 'Incline dumbbell press', 3, 'Chest, front delts, triceps'],
    ['chest-flies', 'Chest flies', 2, 'Chest, stretch at the bottom'],
    ['ohp', 'Overhead shoulder press', 3, 'Shoulders'],
    ['tri-pushdown', 'Tricep pushdowns', 2, 'Triceps'],
    ['cable-tri-ext', 'Cable tricep extension', 3, 'Triceps long head'],
  ] },
  wed: { name: 'Legs + Back', when: 'Wednesday', ex: [
    ['hip-thrust', 'Hip thrusts', 2, 'Glutes'],
    ['leg-ext', 'Leg extensions', 2, 'Quads'],
    ['rdl', 'RDLs', 2, 'Hamstrings, glutes'],
    ['hip-abd-out', 'Hip abductor (in to out)', 3, 'Side glutes'],
    ['lat-pulldown', 'Lat pulldown', 2, 'Back'],
    ['seated-row', 'Seated row', 2, 'Back'],
  ] },
  fri: { name: 'Legs', tag: 'split squats', when: 'Friday', ex: [
    ['bulgarian', 'Bulgarian split squats', 2, 'Quads, glutes'],
    ['back-ext', 'Back extensions', 2, 'Glutes, lower back'],
    ['leg-press', 'Lying leg press', 2, 'Quads, glutes'],
    ['ham-curl', 'Hamstring curls', 3, 'Hamstrings'],
    ['glute-kickback', 'Glute kickbacks', 2, 'Glutes'],
  ] },
  sat: { name: 'Pull', when: 'Saturday', ex: [
    ['lat-pulldown', 'Lat pulldown', 3, 'Back'],
    ['wide-row', 'Horizontal row, elbows flared', 2, 'Upper back, big handles'],
    ['pull-ups', 'Pull-ups', 1, 'Back, biceps'],
    ['bicep-curl', 'Bicep curls', 3, 'Biceps'],
    ['face-pulls', 'Face pulls', 2, 'Rear delts'],
    ['hammer-curl', 'Hammer curls', 2, 'Biceps, forearms'],
  ] },
  sun: { name: 'Legs', tag: 'hip thrusts', when: 'Sunday', ex: [
    ['hip-thrust', 'Hip thrusts', 3, 'Glutes'],
    ['hip-abd-in', 'Hip abductor (out to in)', 2, 'Inner thighs'],
    ['rdl', 'RDLs', 2, 'Hamstrings, glutes'],
    ['cable-kickback', 'Cable kickbacks', 2, 'Glutes'],
  ] },
  upper: { name: 'Upper', alt: true, when: 'any day', ex: [
    ['lat-pulldown', 'Lat pulldown', 2, 'Back'],
    ['incline-db-press', 'Incline dumbbell chest press', 3, 'Chest, front delts, triceps'],
    ['seated-row', 'Seated row', 2, 'Back'],
    ['cable-tri-ext', 'Cable tricep extension', 2, 'Triceps long head'],
    ['face-pulls', 'Face pulls', 2, 'Rear delts'],
    ['bicep-curl', 'Bicep curls', 2, 'Biceps'],
  ] },
};
window.ORDER = ['mon', 'wed', 'fri', 'sat', 'sun', 'upper'];
// Sunday..Saturday. null = rest day.
window.BY_WEEKDAY = ['sun', 'mon', null, 'wed', null, 'fri', 'sat'];
