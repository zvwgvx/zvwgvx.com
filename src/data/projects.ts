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
  },
  {
    slug: "icpc-notebook",
    name: "ICPC Notebook",
    label: "Thinking under pressure",
    category: "Competitive programming",
    affiliation: "Team LVTNB.Raumanian67",
    description: "A team reference notebook prepared for the 2025 ICPC Vietnam National Contest: algorithms, data structures and implementation templates.",
    introduction: [
      "A compact reference for the contest room, prepared for team LVTNB.Raumanian67 at the 2025 ICPC Vietnam National Contest. The notebook connects mathematical ideas with implementations that are practical to look up under time pressure.",
      "Prepared as a team reference, the repository contains a LaTeX source and a PDF notebook, with C++ material covering data structures, graph algorithms, dynamic programming, mathematics and strings.",
      "Competitive programming is part of my academic foundation: careful reasoning, precise implementation and learning to work through difficult problems together."
    ],
    areas: ["Contest-ready reference organization", "Data structures and graph algorithms", "Dynamic programming, mathematics and strings", "C++ implementation templates and LaTeX typesetting"],
    stack: ["C++", "LaTeX", "Algorithms", "Team problem solving"],
    repository: "https://github.com/zvwgvx/team-notebook-for-icpc",
    website: "https://github.com/zvwgvx/team-notebook-for-icpc/blob/main/notebook.pdf",
    selected: true
  },
  {
    slug: "lattice",
    name: "Lattice",
    label: "Systems without a single center",
    category: "Distributed systems",
    affiliation: "SENTIA Lab",
    description: "Exploring peer-to-peer networking and distributed coordination across heterogeneous devices and compute resources.",
    introduction: [
      "Lattice studies how devices and services can form a cooperative network across different environments, from edge nodes to larger compute systems.",
      "The emphasis is on connectivity, identity, trust, resource coordination and reliable communication without assuming a single central machine. It is an engineering direction that supports my interest in the systems beneath long-lived research."
    ],
    areas: ["Peer-to-peer connectivity and discovery", "Node identity and trust", "Distributed resource coordination", "Heterogeneous systems and network resilience"],
    stack: ["Networking", "P2P systems", "Distributed coordination", "Systems engineering"],
    repository: "https://github.com/sentialab-org/lattice",
    selected: false
  },
  {
    slug: "rift",
    name: "RiFT",
    label: "Understanding how systems fail",
    category: "Security research",
    affiliation: "RiFT Research · SENTIA Lab",
    description: "A side research interest in AI-assisted security assessment, program analysis and controlled experimentation.",
    introduction: [
      "RiFT explores how AI-assisted tools might support understanding software and its security boundaries, a direction that grew out of my side interest in security research and CTFs.",
      "The research spans web and source-code assessment, reverse engineering, binary analysis and network-layer security in controlled, explicitly authorized environments. Ethical scope, isolation and responsible handling of findings are part of the research problem."
    ],
    areas: ["Authorized web and source-code security assessment", "Program analysis and reverse-engineering research", "Controlled security experiments and CTF learning", "Tool interoperability, isolation and research boundaries"],
    stack: ["Security research", "Program analysis", "MCP", "Sandboxing"],
    repository: "https://github.com/RiFT-Research/rift",
    selected: false
  },
  {
    slug: "9router",
    name: "9Router",
    label: "Open-source AI tooling",
    category: "Open source",
    affiliation: "Open-source contributions",
    description: "Open-source contribution work relating to AI model routing and interoperability between provider APIs.",
    introduction: [
      "9Router belongs to the broader ecosystem of developer tools that connect coding workflows with multiple AI model providers.",
      "My contribution work relates to compatibility between provider response formats and developer-facing interfaces, including Gemini-to-OpenAI response handling."
    ],
    areas: ["Interoperability between model providers", "AI request and response interfaces", "Developer tooling"],
    stack: ["JavaScript", "Node.js", "API interoperability"],
    repository: "https://github.com/zvwgvx/9router",
    selected: false
  }
];

export const selectedProjects = projects.filter((project) => project.selected);
