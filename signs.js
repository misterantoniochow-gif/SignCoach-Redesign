// SignCoach content: the 26 letters, phrase signs, phrases, and practice words.
//
// Handshape fields (see handshape.js):
//   fingers: [index, middle, ring, pinky] state — "up" | "down" | "hook" | "curve" |
//            "closed" (curled in) | "straight" (no bend, may angle forward) | null (not checked)
//   rules:   checks that define the letter (must pass)
//   soft:    details that cost points but don't block the letter
//   why:     shown by the coach when that check fails, explaining what it changes
//   motion:  "J" | "Z" for letters drawn in the air
//   tricky:  the camera has a hard time seeing this one (tucked thumb)
//
// These are simplified descriptions of ASL handshapes for practice. They should be
// reviewed with qualified Deaf/ASL instructors.

export const LETTERS = {
  A: {fingers: ["down", "down", "down", "down"], rules: ["thumbAlongside"], soft: ["palmForward"],
      steps: ["Make a fist.", "Rest your thumb straight up against the side of your index finger.", "Face your palm toward the camera."],
      why: {thumbAlongside: "In A the thumb sits on the side. Across the front of the fingers makes S; tucked under makes T, N, or M."}},
  B: {fingers: ["up", "up", "up", "up"], rules: [], soft: ["together", "thumbAcrossPalm", "palmForward"],
      steps: ["Hold your four fingers straight up, pressed together.", "Fold your thumb across your palm.", "Face your palm toward the camera."],
      why: {pinky: "All four fingers stand up in B — a folded pinky makes W.", thumbAcrossPalm: "The thumb folds across the palm in B."}},
  C: {fingers: ["curve", "curve", "curve", "curve"], rules: ["thumbGapC"], soft: [],
      steps: ["Curve your fingers together as if holding a cup.", "Curve your thumb underneath, leaving a gap.", "Turn your hand a little so the camera sees the C shape."],
      why: {thumbGapC: "Close the gap and C turns into O."}},
  D: {fingers: ["up", "curve", "closed", "closed"], rules: ["touchMiddle"], soft: ["pointUp"],
      steps: ["Point your index finger straight up.", "Curve your other fingers down so the middle fingertip touches your thumb tip.", "It looks like a lowercase d."],
      why: {touchMiddle: "In D the thumb meets the middle fingertip, making a circle under the index finger.",
            middle: "In D the middle finger curves round to meet the thumb."}},
  E: {fingers: ["hook", "hook", "hook", "hook"], rules: ["thumbUnderTips"], soft: ["palmForward"], tricky: true,
      steps: ["Bend all four fingers down at the middle joints.", "Fold your thumb across your palm, under your fingertips.", "Let your fingertips rest on or just above your thumb."],
      why: {index: "In E the fingers bend at the middle joints like hooks — a full fist would be S or A."}},
  F: {fingers: [null, "up", "up", "up"], rules: ["touchIndex"], soft: ["palmForward"],
      steps: ["Touch your index fingertip to your thumb tip to make a circle.", "Stand your middle, ring, and pinky fingers up, slightly spread.", "It looks like the \"OK\" sign."],
      why: {touchIndex: "The index–thumb circle is what makes F."}},
  G: {fingers: ["up", "down", "down", "down"], rules: ["thumbParallel", "pointSide"], soft: [],
      steps: ["Point your index finger sideways, across your body.", "Hold your thumb parallel, just under your index finger.", "Curl your other fingers in."],
      why: {pointSide: "G points sideways — pointing down makes Q.", thumbParallel: "The thumb runs alongside the index finger in G."}},
  H: {fingers: ["up", "up", "down", "down"], rules: ["together", "pointSide"], soft: ["thumbIn"],
      steps: ["Hold your index and middle fingers out, pressed together.", "Point them sideways, across your body.", "Curl your other fingers in with your thumb over them."],
      why: {pointSide: "H is like U turned sideways.", together: "Keep the two fingers together — spread apart is V."}},
  I: {fingers: ["down", "down", "down", "up"], rules: ["thumbIn"], soft: ["palmForward"],
      steps: ["Make a fist with your thumb across your fingers.", "Raise your pinky straight up."],
      why: {thumbIn: "Stick the thumb out and I becomes Y."}},
  J: {fingers: ["down", "down", "down", "up"], rules: ["thumbIn"], soft: [], motion: "J",
      steps: ["Make the I handshape (pinky up).", "Draw a J in the air with your pinky: straight down, then curve it around."],
      why: {}},
  K: {fingers: ["up", "straight", "down", "down"], rules: ["thumbMidBase", "pointUp"], soft: [],
      steps: ["Raise your index finger straight up.", "Angle your middle finger forward.", "Put your thumb tip up between them, touching your middle finger."],
      why: {thumbMidBase: "The thumb between the two fingers is what makes K instead of V.", pointUp: "K points up — tip it down and it becomes P."}},
  L: {fingers: ["up", "down", "down", "down"], rules: ["thumbOut", "pointUp"], soft: ["palmForward"],
      steps: ["Point your index finger up.", "Stretch your thumb out to the side to make an L."],
      why: {thumbOut: "Without the thumb out it looks like the number 1.", pointUp: "L points up — pointing sideways with the thumb alongside is G."}},
  M: {fingers: ["down", "down", "down", "down"], rules: ["thumbUnderM"], soft: ["palmForward"], tricky: true,
      steps: ["Make a fist.", "Tuck your thumb under your first three fingers.", "The thumb tip peeks out between your ring finger and pinky."],
      why: {thumbUnderM: "Count the fingers over the thumb: 3 for M, 2 for N, 1 for T."}},
  N: {fingers: ["down", "down", "down", "down"], rules: ["thumbUnderN"], soft: ["palmForward"], tricky: true,
      steps: ["Make a fist.", "Tuck your thumb under your index and middle fingers.", "The thumb tip peeks out between your middle and ring fingers."],
      why: {thumbUnderN: "Count the fingers over the thumb: 3 for M, 2 for N, 1 for T."}},
  O: {fingers: ["curve", "curve", "curve", "curve"], rules: ["touchBoth"], soft: [],
      steps: ["Curve all your fingers.", "Touch your fingertips to your thumb tip to make a round O."],
      why: {touchBoth: "Leave a gap between fingers and thumb and it becomes C."}},
  P: {fingers: ["up", "straight", "down", "down"], rules: ["thumbMidBase", "middleDown"], soft: [],
      steps: ["Make a K: index up, middle angled out, thumb between them.", "Tip your whole hand forward so your middle finger points down."],
      why: {middleDown: "P is K pointing down.", thumbMidBase: "Keep the thumb between the index and middle fingers."}},
  Q: {fingers: ["up", "down", "down", "down"], rules: ["thumbParallel", "pointDown"], soft: [],
      steps: ["Make a G: index finger and thumb parallel.", "Turn your hand so they point down at the floor."],
      why: {pointDown: "Q is G pointing down."}},
  R: {fingers: ["up", "up", "down", "down"], rules: ["crossed"], soft: ["thumbIn"],
      steps: ["Raise your index and middle fingers.", "Cross your middle finger over your index finger, like crossing your fingers for luck."],
      why: {crossed: "The crossed fingers are what make R."}},
  S: {fingers: ["down", "down", "down", "down"], rules: ["thumbFront"], soft: ["palmForward"], tricky: true,
      steps: ["Make a fist.", "Wrap your thumb across the front of your fingers."],
      why: {thumbFront: "In S the thumb crosses the front. On the side makes A; tucked under makes T, N, or M."}},
  T: {fingers: ["down", "down", "down", "down"], rules: ["thumbUnderT"], soft: ["palmForward"], tricky: true,
      steps: ["Make a fist.", "Tuck your thumb under your index finger so its tip peeks out between your index and middle fingers."],
      why: {thumbUnderT: "Count the fingers over the thumb: 3 for M, 2 for N, 1 for T."}},
  U: {fingers: ["up", "up", "down", "down"], rules: ["together", "notCrossed", "pointUp"], soft: ["thumbIn"],
      steps: ["Raise your index and middle fingers, pressed together.", "Hold your ring finger and pinky down with your thumb."],
      why: {together: "Spread the fingers and U becomes V.", pointUp: "U points up — sideways makes H.", notCrossed: "Crossing the fingers makes R."}},
  V: {fingers: ["up", "up", "down", "down"], rules: ["apart", "notCrossed", "thumbNotBetween"], soft: ["pointUp"],
      steps: ["Raise your index and middle fingers in a V.", "Hold your ring finger and pinky down with your thumb."],
      why: {apart: "Press them together and V becomes U.", thumbNotBetween: "A thumb between the fingers makes K.",
            ring: "Only two fingers stand up in V — three makes W."}},
  W: {fingers: ["up", "up", "up", "down"], rules: [], soft: ["thumbIn", "palmForward"],
      steps: ["Raise your index, middle, and ring fingers, spread apart.", "Hold your pinky down with your thumb."],
      why: {ring: "W has three fingers up — two makes V.", pinky: "Keep the pinky down — four fingers up looks like B."}},
  X: {fingers: ["hook", "down", "down", "down"], rules: [], soft: ["thumbIn"],
      steps: ["Raise your index finger, then bend it into a hook.", "Curl your other fingers in, with your thumb resting on them."],
      why: {index: "The hooked index finger is what makes X."}},
  Y: {fingers: ["down", "down", "down", "up"], rules: ["thumbOut"], soft: [],
      steps: ["Stretch out your thumb and pinky.", "Fold your three middle fingers down.", "Like a \"hang loose\" sign."],
      why: {thumbOut: "Tuck the thumb in and Y becomes I."}},
  Z: {fingers: ["up", "down", "down", "down"], rules: ["thumbIn"], soft: [], motion: "Z",
      steps: ["Point your index finger (like the number 1).", "Draw a Z in the air: across, diagonally down, across."],
      why: {}},
};
export const ALPHABET = Object.keys(LETTERS);

// Handshapes used by phrase signs.
export const SIGN_SHAPES = {
  FLAT: {fingers: ["up", "up", "up", "up"], rules: [], soft: ["together"], label: "flat hand"},
  FIST: {fingers: ["down", "down", "down", "down"], rules: [], soft: [], label: "fist"},
  FIVE: {fingers: ["up", "up", "up", "up"], rules: ["thumbOut"], soft: ["apart"], label: "open hand, fingers spread"},
  ILY: {fingers: ["up", "down", "down", "up"], rules: ["thumbOut"], soft: [], label: "I-love-you hand",
        why: {thumbOut: "Thumb, index, and pinky all stick out in I-LOVE-YOU.", middle: "Keep your middle and ring fingers folded down."}},
  ONE: {fingers: ["up", "down", "down", "down"], rules: [], soft: ["thumbIn"], label: "pointing index finger"},
  W: {...LETTERS.W, label: "W hand"},
  NO: {fingers: [null, null, "down", "down"], rules: [], soft: [], label: "index + middle with thumb"},
};

// One-handed signs. location: where on the body (needs face tracking);
// anchor: the part of the hand that should be there; motion: what the hand does.
export const SIGNS = {
  HELLO:    {english: "hello", shape: "FLAT", location: "forehead", anchor: "fingertips", motion: "away",
             steps: ["Flat hand, fingers together.", "Touch your fingertips to the side of your forehead.", "Move your hand out and away, like a small salute."]},
  THANKYOU: {english: "thank you", shape: "FLAT", location: "chin", anchor: "fingertips", motion: "away",
             steps: ["Flat hand, fingers together.", "Touch your fingertips to your chin.", "Move your hand forward and down, toward the person you're thanking."]},
  PLEASE:   {english: "please", shape: "FLAT", location: "chest", anchor: "palm", motion: "circle",
             steps: ["Flat hand on the middle of your chest.", "Rub it in a circle."]},
  SORRY:    {english: "sorry", shape: "FIST", location: "chest", anchor: "palm", motion: "circle",
             steps: ["Make a fist (A or S).", "Rub it in a circle on your chest."]},
  YES:      {english: "yes", shape: "FIST", location: null, anchor: "knuckles", motion: "nod",
             steps: ["Make a fist (S).", "Bend your wrist up and down, like a head nodding \"yes\"."]},
  NO:       {english: "no", shape: "NO", location: null, anchor: "fingertips", motion: "snap",
             steps: ["Hold out your index and middle fingers with your thumb.", "Snap the two fingers closed onto your thumb.", "Do it twice."]},
  ILY:      {english: "I love you", shape: "ILY", location: null, anchor: "palm", motion: "hold",
             steps: ["Raise your thumb, index finger, and pinky.", "Fold your middle and ring fingers down.", "Palm faces out."]},
  ME:       {english: "me / I", shape: "ONE", location: "chest", anchor: "index", motion: "hold",
             steps: ["Point your index finger.", "Point at (or touch) the middle of your chest."]},
  MY:       {english: "my", shape: "FLAT", location: "chest", anchor: "palm", motion: "hold",
             steps: ["Flat hand, fingers together.", "Place your palm flat on your chest."]},
  FINE:     {english: "fine", shape: "FIVE", location: "chest", anchor: "thumb", motion: "hold",
             steps: ["Spread all five fingers.", "Tap your thumb on your chest."]},
  MOTHER:   {english: "mother", shape: "FIVE", location: "chin", anchor: "thumb", motion: "hold",
             steps: ["Spread all five fingers.", "Tap your thumb on your chin."]},
  FATHER:   {english: "father", shape: "FIVE", location: "forehead", anchor: "thumb", motion: "hold",
             steps: ["Spread all five fingers.", "Tap your thumb on your forehead."]},
  WATER:    {english: "water", shape: "W", location: "chin", anchor: "index", motion: "hold",
             steps: ["Make a W (three fingers up).", "Tap your index finger on your chin."]},
};

// ASL word order and grammar differ from English; these are common beginner versions.
export const PHRASES = [
  {id: "hello", english: "Hello!", signs: ["HELLO"]},
  {id: "thanks", english: "Thank you", signs: ["THANKYOU"]},
  {id: "ily", english: "I love you", signs: ["ILY"]},
  {id: "yesplease", english: "Yes, please", signs: ["YES", "PLEASE"]},
  {id: "nothanks", english: "No, thank you", signs: ["NO", "THANKYOU"]},
  {id: "sorry", english: "I'm sorry", signs: ["SORRY"]},
  {id: "fine", english: "I'm fine", signs: ["ME", "FINE"]},
  {id: "water", english: "Water, please", signs: ["WATER", "PLEASE"]},
  {id: "mom", english: "My mom", signs: ["MY", "MOTHER"]},
  {id: "dad", english: "My dad", signs: ["MY", "FATHER"]},
  {id: "intro", english: "Hi, I'm …", signs: ["HELLO", "ME", "#name"], needsName: true},
];

export const WORDS = {
  easy: ["CAT", "DOG", "SUN", "HAT", "BED", "CUP", "FISH", "MILK", "BIRD", "LAMP", "DESK", "FROG", "GIFT", "WIND", "CLOUD", "PLANT", "BREAD"],
  doubles: ["BOOK", "BALL", "TREE", "MOON", "DOOR", "EGG", "BEE", "FALL", "HELLO", "APPLE", "KITTEN", "GOOD"],
  challenge: ["JAM", "JOY", "ZOO", "ZIP", "QUIZ", "JUMP", "QUEEN", "JUICE", "PIZZA", "ZEBRA", "JELLY", "JAZZ"],
};
