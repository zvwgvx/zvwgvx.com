export type Project = {
  slug: string;
  name: string;
  label: string;
  category: string;
  affiliation: string;
  description: string;
  introduction: string[];
  areas: string[];
  stack: string[];
  repository?: string;
  website?: string;
  selected: boolean;
};

export const projects: Project[] = [
  {
    slug: "aelia",
    name: "AELIA",
    label: "A question of continuity",
    category: "Cognitive AI research",
    affiliation: "SENTIA Lab",
    description: "Exploring how identity, memory, affect and social models could shape a persistent artificial entity.",
    introduction: [
      "AELIA is my central research direction: how might an artificial entity develop continuity of identity, internal models, independent goals and behavior shaped by experience over time?",
      "The work brings together memory and belief formation, self and world models, affective processes, social relationships and Theory of Mind. My long-term goal is to become a cognitive researcher; AELIA is a way to explore the questions that draw me toward that field.",
      "These are experimental computational models; simulating cognitive processes is not evidence of consciousness."
    ],
    areas: ["Identity, continuity and long-term agency", "Autobiographical memory, beliefs and self/world models", "Affect, appraisal and experience-shaped behavior", "Social cognition, relationships and Theory of Mind"],
    stack: ["Cognitive architectures", "Memory & identity", "Agent systems", "Social cognition"],
    repository: "https://github.com/sentialab-org/AELIA",
    selected: true
  },
  {
    slug: "opusmc",
    name: "Opus Client",
    label: "From player to builder",
    category: "Client engineering",
    affiliation: "Opus Client",
    description: "A Minecraft client engineering project, born from a personal interest in competitive PvP and thoughtful client design.",
    introduction: [
      "Minecraft is the only game I play. Ranked Bedwars and Bedfight — with the occasional relaxed session on modern servers — are the personal motivation behind Opus Client.",
      "The engineering interest is broader than the game: interactive client architecture, runtime performance, rendering, input, networking and a modular design that remains understandable.",
      "Longer-term, I want to explore AI-assisted modules for Opus. It is a product and engineering interest alongside my main cognitive research ambition."
    ],
    areas: ["Interactive client architecture and modular design", "Rendering and runtime performance", "Input and networking systems", "Reliability and a considered player experience"],
    stack: ["Java", "Client runtime", "Performance", "Networking"],
    repository: "https://github.com/opusclient",
    selected: true
  }
];

export const selectedProjects = projects.filter((project) => project.selected);
