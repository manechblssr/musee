/**
 * English version of the museum data. Each block mirrors its French source (same order,
 * same ids) and is merged over it by translate() when the visitor chooses English.
 */
export const EN = {
  rooms: {
    hall: { name: "Entrance Hall", subtitle: "Welcome, profile and orientation" },
    rouge: { name: "Great Red Gallery", subtitle: "Main projects" },
    expo: { name: "Exhibition Room", subtitle: "Gallery of drawings and paintings" },
    boutique: { name: "Museum Shop", subtitle: "Contact, networks, guestbook" },
    wc: { name: "Restrooms", subtitle: "Powder rooms, Gentlemen's side and Ladies' side" },
  },

  profile: {
    role: "AI student",
    location: "Paris, France",
    intro:
      "Welcome, dear visitor, to my museum. My name is Manech Blossier, I am 18 and I am studying for a bachelor's degree in AI at ECE, the electronics engineering school in Paris (15th arrondissement). In this grand museum I share the projects I design and have designed alongside my studies, for myself and for the people close to me, most of the time to solve a real problem.",
    approach: [
      {
        title: "In high school",
        text: "I took a technology baccalaureate (STI2D) at LaSalle Passy Buzenval in Rueil-Malmaison, graduated with honours, and was a laureate of the Engineering Sciences Olympiad, ranked 2nd in the Versailles academic region two years in a row thanks to the SmartLine project, on display in the Great Red Gallery.",
      },
      {
        title: "Looking ahead",
        text: "After the bachelor's I plan to continue with a Master's degree, or to join my school's engineering programme for two more years.",
      },
    ],
    timeline: [
      {
        tense: "What I have done",
        items: [
          { text: "SmartLine is a smart-road system that analyses traffic in real time to optimise flow, reduce congestion and make roads safer for everyone." },
          { text: "Biblio B1 is a web platform for our class that gathers our teachers' resources, giving simple, modern and organised access to their content and projects. We add the resources ourselves (lessons, homework, tests…)." },
        ],
      },
      {
        tense: "What I am doing",
        items: [
          { text: "Où est mon livre ? (Where's my book?), a mobile app that tells you which nearby independent bookshop has a book on the shelf, can order it, or doesn't have it." },
        ],
      },
      {
        tense: "What I plan to do",
        items: [
          { text: "Publish Où est mon livre ? on the app stores and connect it to the bookshops' real stock." },
          { project: "a no-code website builder", text: "The idea is to build a website without coding: move, write and add all kinds of elements on a blank page to make your own personalised site, without writing a single line of code (the code follows the changes you make on the page)." },
          { text: "Open new rooms in this museum: every finished project comes in with its label." },
        ],
      },
    ],
    availability: { label: "Open to conversations and collaborations", detail: "Reply within a few working days." },
    contacts: [
      { label: "Email" },
      { label: "GitHub" },
      { label: "LinkedIn", value: "Professional profile" },
      { label: "Instagram · Smartline", value: "Smartline account" },
      { label: "Où est mon livre ?", value: "The app, coming soon to the stores" },
    ],
  },

  projects: {
    "ou-est-mon-livre": {
      title: "Où est mon livre ?",
      statusLabel: "Being hung",
      summary:
        "Search for a book, see which bookshops near you have it, on the shelf or to order, and reserve it. Already 964 bookshops in the Île-de-France region on the map.",
      curatorial:
        "Born of a simple frustration: knowing whether a book is waiting in a neighbourhood bookshop before making the trip. The app queries the bookshops around you for an ISBN and sorts each address into three states, each with its own colour: on the shelf, to order, unavailable. This museum's palette comes from it.",
      challenges: [
        "Separate the interface from the stock sources with a provider contract: a demo dataset today, the bookshops' real stock tomorrow, without touching the screens.",
        "Validate every network response with Zod schemas so that incomplete data never reaches the screen.",
        "Filter and sort by distance, price, availability and opening hours, with the ordering delay shown when the book is not on the shelf.",
        "Add second-hand and donations, import of a Babelio library, synced favourite bookshops and a bilingual interface.",
      ],
      stack: [
        { role: "File-based navigation, Home and Map tabs" },
        { role: "iOS and Android interface" },
        { role: "Strict types and validation schemas" },
        { role: "Request caching and refresh" },
        { role: "Authentication, favourites, basket" },
      ],
      architecture: [
        { layer: "Screens", items: ["Home", "Map", "Bookshop page", "Basket", "Second-hand"] },
        { layer: "Components", items: ["BookstoreCard", "StatusBadge", "Search filters"] },
        { layer: "Services", items: ["BookstoreProvider contract", "Demo provider", "Remote provider"] },
        { layer: "Data", items: ["Supabase Auth", "favorite_bookstores table", "Zod schemas"] },
      ],
      links: { demoLabel: "Visit the site" },
    },
    smartline: {
      statusLabel: "OSI 2025 finalist",
      medium: "Arduino Mega, ultrasonic sensors, AI camera, solar power",
      summary:
        "Motorised, connected central reservations that move with the traffic to open an extra lane wherever rush hour needs it.",
      curatorial:
        "A project from my last two years of high school (a 72-hour project) at LaSalle Passy Buzenval, carried out by four of us and a finalist of the 2026 Engineering Sciences Olympiad. Instead of widening the road, SmartLine moves the central reservation: motorised blocks, powered by their own solar panels, slide towards the less busy direction and create an extra lane in real time. I was mainly in charge of the electronics and the 3D modelling.",
      challenges: [
        "Measure vehicle density in each direction with four ultrasonic sensors, continuously, without false alarms.",
        "Decide on the reconfiguration with the Arduino Mega and an AI vision camera that spots disruptions.",
        "Move a module without damaging the road: the stepper motor lowers the platform through a worm screw, the DC motors drive the block, then the platform rises to lock it in place.",
        "Secure every manoeuvre with LED signalling and camera supervision, running entirely on solar power.",
      ],
      stack: [
        { role: "Motor and sensor control" },
        { name: "Ultrasonic sensors", role: "Traffic density in each direction" },
        { name: "AI camera", role: "Disruption detection" },
        { name: "Stepper and DC motors", role: "Platform lift, module drive" },
        { name: "Solar panels", role: "Full autonomy for each module" },
      ],
      architecture: [
        { layer: "Detection", items: ["4 ultrasonic sensors", "AI camera"] },
        { layer: "Decision", items: ["Arduino Mega", "Density thresholds", "Reconfiguration"] },
        { layer: "Motion", items: ["Worm screw", "Stepper motor", "DC motors"] },
        { layer: "Safety", items: ["LED signalling", "Platform lock", "Supervision"] },
      ],
      links: { demoLabel: "Visit the site" },
    },
    "biblio-b1": {
      statusLabel: "In service",
      summary:
        "The B1 class's study library: lessons, runnable exercises with automatic checking, questions and answers, homework and timetable.",
      curatorial:
        "A tool born in class, for the class. The teacher's lessons and the class folders are gathered in one place, and every exercise runs directly in the browser, in C, Python or JavaScript, with automatic checking. No server to host: the site is static, and Supabase keeps the accounts and files.",
      challenges: [
        "Run C, Python and JavaScript in the browser with WebAssembly, without a compute server.",
        "Protect every piece of data with Supabase security rules (RLS): pending account, approved account, read-only guest, administrator; tested automatically.",
        "Approve sign-ups from Telegram, with Accept and Reject buttons right in the bot's message, plus a Telegram channel for live notifications and alerts.",
        "Import the teacher's repository into a working database, sync it with Supabase, and pre-compute exercise checks with a local model (Qwen).",
      ],
      stack: [
        { role: "Static export published by GitHub Actions" },
        { role: "Interface and import scripts" },
        { role: "Accounts, Postgres with RLS, private files, functions" },
        { role: "C, Python and JavaScript engines in the browser" },
        { role: "Notifications and account approval" },
      ],
      architecture: [
        { layer: "Site", items: ["Library", "Exercises", "Questions", "Homework", "Timetable"] },
        { layer: "Execution", items: ["C", "Python", "JavaScript", "Automatic checking"] },
        { layer: "Data", items: ["Supabase Auth", "Postgres + RLS", "One-hour signed links"] },
        { layer: "Tools", items: ["SQLite import", "Sync", "Local Qwen solver"] },
      ],
      links: { demoLabel: "Visit the site" },
    },
  },

  frames: {
    regence: "Grand monumental Régence frame, carved and gilded wood",
    neoclassique: "Neoclassical frame, gilded limewood",
    medaillon: "Oval medallion frame",
    cassetta: "Cassetta frame, Veneto",
    rocaille: "Louis XV rocaille frame",
    vitrine: "Display case on a plinth",
  },
};
