import { exercises } from './fitness.js'

export const groups = {
  Chest: ['chest'], Back: ['upper-back','lower-back'], Shoulders: ['front-deltoids'],
  Biceps: ['biceps'], Triceps: ['triceps'], Abs: ['abs','obliques'],
  Quads: ['quadriceps'], Hamstrings: ['hamstring'], Glutes: ['gluteal'],
  Calves: ['calves'], Forearms: ['forearm'], Traps: ['trapezius']
}

import guides from './guides.json'

// Preserve the tracker configuration and IDs used by existing saved splits.
export const catalog = guides.map(guide=>({
  ...exercises.find(e=>e.id===guide.id), ...guide,
}))
export const lookup = Object.fromEntries(catalog.map(e=>[e.id,e]))

// id:sets:reps. Counts for alternating exercises are per side.
function day(name, prescription) {
  return { name, items:prescription.split(' ').map(token=>{
    const [id,sets,reps] = token.split(':')
    if (!lookup[id]) throw Error('Unknown exercise '+id)
    return {id,sets:Number(sets),reps:Number(reps)}
  }) }
}
const homeA = day('Full body A','squat:2:10 knee_push_up:2:6 reverse_snow_angel:2:8 glute_bridge:2:10 dead_bug:2:6')
const homeB = day('Full body B','reverse_lunge:2:6 incline_push_up:2:8 hamstring_walkout:2:5 calf_raise:2:12 reverse_crunch:2:8')
const upper = day('Upper body A','bench_press:3:6 dumbbell_row:3:8 shoulder_press:3:8 lat_pulldown:3:10 biceps_curl:2:12')
const upperB = day('Upper body B','pullup:3:5 chest_press:3:10 seated_row:3:10 lateral_raise:3:12 rope_pushdown:2:12')
const lower = day('Lower body A','back_squat:3:6 romanian_deadlift:3:8 reverse_lunge:3:10 seated_calf_raise:3:12 dead_bug:2:8')
const lowerB = day('Lower body B','hip_thrust:3:8 leg_press:3:10 leg_curl:3:12 standing_calf_raise:3:12 cable_crunch:2:12')
const push = day('Push','chest_press:3:10 shoulder_press:3:8 cable_fly:2:12 lateral_raise:2:12 rope_pushdown:3:10')
const pull = day('Pull','lat_pulldown:3:10 seated_row:3:10 rear_delt_fly:2:12 dumbbell_shrug:2:10 hammer_curl:3:10')
const legs = day('Legs','leg_press:3:10 dumbbell_romanian_deadlift:3:10 hip_thrust:3:10 leg_curl:2:12 calf_raise:3:15')
const heavyPush = day('Bench focus','bench_press:4:4 overhead_press:3:6 incline_bench_press:3:8 overhead_extension:3:10')
const heavyPull = day('Row focus','bent_over_row:4:5 pullup:4:6 face_pull:3:12 barbell_curl:3:8')
const heavyLegs = day('Squat focus','back_squat:4:4 romanian_deadlift:4:6 leg_press:3:8 seated_calf_raise:3:12')
function plan(name,level,goal,kit,description,...days) {
  return {name,level,goal,kit,description,days}
}
export const programs = [
  plan('At home','Beginner','General fitness','Bodyweight','Two short sessions for a small space. Use a stable raised surface for incline push-ups.',homeA,homeB),
  plan('Full body','Beginner','Strength','Dumbbells','Three sessions built around a pair of dumbbells. Leave a rest day between sessions.',
    day('Squat & row','goblet_squat:2:8 dumbbell_row:2:8 shoulder_press:2:8 dead_bug:2:6'),
    day('Hinge & press','dumbbell_romanian_deadlift:2:8 pushup:2:6 hammer_curl:2:10 calf_raise:2:12'),
    day('Lunge & lift','reverse_lunge:2:8 dumbbell_row:2:10 shoulder_press:2:8 glute_bridge:2:12')),
  plan('Gym basics','Beginner','Muscle gain','Gym','Two full-body workouts with machines and free weights.',
    day('Foundation A','leg_press:2:10 chest_press:2:10 seated_row:2:10 leg_curl:2:10 biceps_curl:2:10'),
    day('Foundation B','goblet_squat:2:10 lat_pulldown:2:10 shoulder_press:2:10 glute_bridge:2:12 rope_pushdown:2:10')),
  plan('Push, pull, legs','Intermediate','Muscle gain','Gym','Three focused sessions, grouped by movement pattern.',push,pull,legs),
  plan('Upper / lower','Intermediate','Strength','Gym','Alternate upper and lower sessions with a break between pairs.',upper,lower,upperB,lowerB),
  plan('No weights','Intermediate','General fitness','Bodyweight','Three bodyweight sessions with a separate core day.',
    day('Upper body','pushup:3:10 reverse_snow_angel:3:12 pike_push_up:3:6 close_grip_push_up:2:6'),
    day('Lower body','squat:3:15 reverse_lunge:3:10 hamstring_walkout:3:6 single_leg_calf_raise:3:12'),
    day('Core & hips','dead_bug:3:10 glute_bridge:3:15 bicycle_crunch:3:12 mountain_climber:3:12')),
  plan('Strength block','Advanced','Strength','Gym','Three main lift days and one accessory day. Space the two leg sessions apart.',heavyPush,heavyLegs,heavyPull,lowerB),
  plan('Five day hybrid','Advanced','Muscle gain','Gym','An upper and lower pair followed by a three-day rotation. Take a break after day two.',upper,lower,push,pull,legs),
  plan('Double rotation','Advanced','Muscle gain','Gym','A lower-rep push, pull and legs sequence followed by a higher-rep rotation.',heavyPush,heavyPull,heavyLegs,push,pull,legs)
]
export const initial = {active:0, index:0, favorites:[], splits:[{name:'My split',days:[{name:'Day 1',items:[]}]}]}
