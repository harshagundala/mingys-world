export type GuestKind =
  | "hare"
  | "fox"
  | "bear"
  | "owl"
  | "mouse"
  | "badger"
  | "deer"
  | "robin"
  | "beaver"
  | "squirrel";
export type Food =
  | "roll"
  | "soup"
  | "potatoes"
  | "pie"
  | "stuffing"
  | "beans"
  | "tart"
  | "roast";
export type Scenery = "orchard" | "marsh" | "mountain" | "home";
export type Tactile = "chop" | "stir" | "pour" | "knead" | "flip";
export type Ticket = {
  guest: string;
  kind: GuestKind;
  dish: string;
  food: Food;
  request: string;
  pantry: string;
  stove: string;
  prep: [Tactile, string];
  cook: [Tactile, string];
  finish: [Tactile, string];
  thanks: string;
};
type Stop = {
  station: string;
  scenery: Scenery;
  arrival: string;
  keepsake: string;
  tickets: [Ticket, Ticket];
};

export const stops: Stop[] = [
  {
    station: "Windfall Orchard",
    scenery: "orchard",
    arrival:
      "The dining car was booked for two. At the first signal a hare waves an empty lunch tin. The people keeping the line open tonight never got to leave for dinner.",
    keepsake: "a jar of apple butter",
    tickets: [
      {
        guest: "Nell",
        kind: "hare",
        dish: "Orchard pull-aparts",
        food: "roll",
        request:
          "Nell runs the points. Even with her big gloves on, she can tear a warm roll in half to share.",
        pantry: "Apple butter",
        stove: "Butter skillet",
        prep: ["knead", "Fold the apple butter into the dough"],
        cook: ["stir", "Swirl butter around the skillet"],
        finish: ["flip", "Turn the little rolls golden"],
        thanks:
          "Nell tears off the smallest roll and slips it into a switchman’s mitten. “He always forgets his break.”",
      },
      {
        guest: "Bram",
        kind: "badger",
        dish: "Brown-butter mash",
        food: "potatoes",
        request:
          "Bram grows potatoes between the sidings. Tonight the last sack is riding in the luggage rack.",
        pantry: "Chives",
        stove: "Copper kettle",
        prep: ["chop", "Snip the chives"],
        cook: ["stir", "Brown the butter until nutty"],
        finish: ["stir", "Whip the potatoes into soft peaks"],
        thanks:
          "Bram clears his plate with the heel of his bread. “My dad always left a lump so you’d know they were real potatoes.”",
      },
    ],
  },
  {
    station: "Cranberry Narrows",
    scenery: "marsh",
    arrival:
      "The bridge crew is taking Thanksgiving dinner at three different watch posts. A length of blue twine comes in through the hatch. The car becomes a parcel kitchen.",
    keepsake: "a crock of cranberry relish",
    tickets: [
      {
        guest: "Dot",
        kind: "beaver",
        dish: "Cranberry hand pies",
        food: "pie",
        request:
          "Dot winds the drawbridge. She asks for something she can eat with one hand on the brake.",
        pantry: "Orange zest",
        stove: "Baking stone",
        prep: ["knead", "Crimp the little half-moons"],
        cook: ["pour", "Brush the stone with butter"],
        finish: ["flip", "Turn the pies on the hot stone"],
        thanks:
          "At the bridge house Dot splits the parcel with the night guard. A red thumbprint comes back on the thank-you slip.",
      },
      {
        guest: "Pip",
        kind: "mouse",
        dish: "Squash & cider soup",
        food: "soup",
        request:
          "Pip takes the temperature of the river every hour. The flask in his pocket has been empty since noon.",
        pantry: "Fresh ginger",
        stove: "Soup pot",
        prep: ["chop", "Shave the ginger wafer-thin"],
        cook: ["stir", "Warm the squash stock"],
        finish: ["pour", "Fill the enamel flask"],
        thanks:
          "Pip warms both paws around the flask. By the time he whistles the all-clear, his whiskers smell of cider.",
      },
    ],
  },
  {
    station: "Switchback Summit",
    scenery: "mountain",
    arrival:
      "The kitchen lamp swings as the train enters the old snow shed. There is a serving hatch at each end of the dark platform. A bell code tells the crew which one to open.",
    keepsake: "a tin of toasted chestnuts",
    tickets: [
      {
        guest: "Mica",
        kind: "fox",
        dish: "Chestnut stuffing",
        food: "stuffing",
        request:
          "Mica has shoveled snow since dawn. She asks for a corner piece with all the crispy edges.",
        pantry: "Chestnuts",
        stove: "Iron griddle",
        prep: ["chop", "Rough-chop the chestnuts"],
        cook: ["pour", "Baste the hot iron"],
        finish: ["flip", "Lift out a crisp corner"],
        thanks:
          "Mica knocks a rhythm against the empty tin. An answering rhythm comes through the dark. There is another crew up ahead.",
      },
      {
        guest: "Orson",
        kind: "owl",
        dish: "Maple green beans",
        food: "beans",
        request:
          "Orson has the long watch in the signal box. A pan of beans always makes the whole place smell like home.",
        pantry: "Maple syrup",
        stove: "Butter skillet",
        prep: ["chop", "Trim the ends from the beans"],
        cook: ["stir", "Toast the pepper in butter"],
        finish: ["flip", "Toss the beans through the glaze"],
        thanks:
          "Orson opens the upstairs window. Warm steam spills over the sill, and the old station clock strikes dinner.",
      },
    ],
  },
  {
    station: "Home Table Terminal",
    scenery: "home",
    arrival:
      "Every bench in the station has been pushed up to the same long table. Nell, Dot and the night crew have brought jars and tins. The last two dishes can taste like the whole journey.",
    keepsake: "two seats at the table",
    tickets: [
      {
        guest: "Ada",
        kind: "deer",
        dish: "Harvest pot roast",
        food: "roast",
        request:
          "Ada keeps the lost-property counter. Her recipe says “something from a friend” in the space where the last ingredient ought to be.",
        pantry: "Rosemary",
        stove: "Dutch oven",
        prep: ["chop", "Strip and chop the rosemary"],
        cook: ["pour", "Spoon stock into the Dutch oven"],
        finish: ["pour", "Spoon gravy over the roast"],
        thanks:
          "Ada passes the platter all the way down the table before taking her own share. Somehow a hot portion comes right back.",
      },
      {
        guest: "June",
        kind: "bear",
        dish: "Thanksgiving pear tart",
        food: "tart",
        request:
          "June baked for this train for thirty years. She has never tasted dessert from the passenger side of the counter.",
        pantry: "Cinnamon",
        stove: "Baking stone",
        prep: ["knead", "Pleat the crust around the pears"],
        cook: ["stir", "Melt the sugar into amber"],
        finish: ["pour", "Glaze the last warm tart"],
        thanks:
          "June asks who taught you to bake. Then she writes both your names on the grease-spotted recipe and tucks it back beside the stove.",
      },
    ],
  },
];

export const pantryBins = [
  "Apple butter",
  "Chives",
  "Orange zest",
  "Fresh ginger",
  "Chestnuts",
  "Maple syrup",
  "Rosemary",
  "Cinnamon",
];
export const stoveGear = [
  "Butter skillet",
  "Copper kettle",
  "Baking stone",
  "Soup pot",
  "Iron griddle",
  "Dutch oven",
];
export const terminals = ["Bridge house", "Gauge post"];
export const garnishes = [
  "Orchard apple butter",
  "Cranberry relish",
  "Toasted chestnuts",
];
export const wishes = [
  "The hands that made dinner",
  "The seat beside me",
  "A warm way home",
  "One more trip together",
];
