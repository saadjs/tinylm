export type Theme = "forest" | "space" | "ocean"
export type Story = Theme | "custom"

export interface Book {
  title: string
  starts: string[]
  lessons: string
  quiz: string
}

function book(
  title: string,
  starts: string[],
  endings: string[][],
  quiz: string
): Book {
  return {
    title,
    starts,
    quiz,
    lessons: endings
      .flatMap((lines, i) => lines.map((line) => `${starts[i]} ${line}.`))
      .join("\n"),
  }
}

export const books: Record<Theme, Book> = {
  forest: book(
    "Forest tales",
    [
      "The little fox found a",
      "Inside the tree was a",
      "A squirrel carried a",
      "The rabbit followed a",
    ],
    [
      [
        "key to a tiny door",
        "key to a secret garden",
        "key to the moon",
        "key under a leaf",
        "key under the old oak",
        "key beside a stream",
        "key that could sing",
        "key that opened a chest",
        "key hidden in a flower",
        "key made of gold",
        "mushroom with white spots",
        "mushroom with a little door",
        "mushroom that could talk",
        "mushroom that glowed at night",
        "mushroom under a leaf",
        "mushroom by the stream",
        "mushroom as tall as a tree",
        "map of the forest",
        "map of a secret garden",
        "map to a hidden chest",
        "map to the moon",
        "map inside a bottle",
        "flower with golden petals",
        "flower that could sing",
        "flower beside a stream",
        "star in the grass",
        "star that fell from the sky",
      ],
      [
        "chest full of stars",
        "chest of gold",
        "chest with a lock",
        "butterfly with blue wings",
        "map to a tiny door",
        "key to a secret garden",
        "star in a jar",
      ],
      [
        "flower for a friend",
        "flower in a basket",
        "flower on its head",
        "key to the tree",
        "star in its paws",
        "mushroom to the stream",
        "map of the woods",
      ],
      [
        "butterfly into a garden",
        "butterfly to the old oak",
        "butterfly through the trees",
        "star into the sky",
        "map to a chest",
        "flower down the stream",
        "fox into the forest",
      ],
    ],
    "The little fox found a key to a secret door.\nInside the tree was a chest full of gold.\nThe rabbit followed a butterfly to the stream."
  ),
  space: book(
    "Space explorers",
    [
      "The astronaut spotted a",
      "On the moon we found a",
      "We flew past a",
      "Out of the dust came a",
    ],
    [
      [
        "planet with silver rings",
        "planet with three moons",
        "planet with purple clouds",
        "planet made of ice",
        "planet made of candy",
        "planet hidden behind the moon",
        "planet covered in flowers",
        "planet shaped like a star",
        "rocket with a red nose",
        "rocket with golden wings",
        "rocket on the moon",
        "rocket flying past a star",
        "rocket full of tiny explorers",
        "rocket that ran on starlight",
        "comet with a blue tail",
        "comet racing past the moon",
        "comet made of ice",
        "comet flying past a planet",
        "comet in the distance",
        "moon in the distance",
        "moon made of cheese",
        "moon with tiny rings",
        "star that shone like gold",
        "star that blinked twice",
      ],
      [
        "map of the stars",
        "map to a hidden planet",
        "key to a rocket",
        "star in the dust",
        "rocket full of flowers",
        "flower made of ice",
      ],
      [
        "star that blinked twice",
        "star that shone like gold",
        "moon with silver rings",
        "comet made of ice",
        "rocket with golden wings",
        "planet with three moons",
      ],
      [
        "rocket made of ice",
        "rocket full of stars",
        "comet with a blue tail",
        "star that could sing",
        "butterfly with golden wings",
        "moon made of candy",
      ],
    ],
    "The astronaut spotted a planet with golden rings.\nOn the moon we found a rocket full of candy.\nWe flew past a comet with a silver tail."
  ),
  ocean: book(
    "Ocean wonders",
    [
      "The sea turtle saw a",
      "Under the waves was a",
      "The dolphin found a",
      "A seahorse followed a",
    ],
    [
      [
        "shell with pink stripes",
        "shell with a pearl inside",
        "shell that sang a song",
        "shell that glowed in the dark",
        "shell on the sand",
        "shell under a rock",
        "shell beside a cave",
        "shell full of bubbles",
        "fish with golden scales",
        "fish with blue stripes",
        "fish that blew bubbles",
        "fish that could fly",
        "fish hiding in the seaweed",
        "fish swimming in circles",
        "crab with a shiny crown",
        "crab with a little hat",
        "crab hiding under a rock",
        "crab dancing on the sand",
        "chest full of gold",
        "chest full of pearls",
        "chest in the sand",
        "star in a pool",
        "star under the waves",
      ],
      [
        "chest of shiny pearls",
        "chest full of bubbles",
        "fish with blue stripes",
        "crab on a rock",
        "shell with a pearl inside",
        "flower made of coral",
      ],
      [
        "key to a chest",
        "key in the seaweed",
        "shell with pink stripes",
        "map of the reef",
        "crab with a crown",
        "fish that could fly",
      ],
      [
        "fish into a cave",
        "fish through the seaweed",
        "crab into the waves",
        "star in the dark",
        "map to a chest",
        "turtle to the reef",
      ],
    ],
    "The sea turtle saw a shell in the sand.\nUnder the waves was a chest full of gold.\nThe dolphin found a fish with pink stripes."
  ),
}

export const themes = Object.keys(books) as Theme[]
export const titleFor = (story: Story) =>
  story === "custom" ? "My words" : books[story].title
export const demoLesson =
  "I like apples.\nI like apples.\nI like bananas.\nI like grapes."
export const windows = [3, 8, 16, 32]
