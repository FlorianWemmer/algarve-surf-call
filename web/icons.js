// Icons and small drawings, all drawn by hand for this page. icon(name, size, title) gives one icon on a 24 grid,
// icon.art(name, attrs) a larger drawing in its own viewBox. Everything takes the text colour. icon.names, icon.art.names list them.
const icon = (() => {
  // One icon is a list of parts split by "|". "M...": a line. "o x y r": a ring. ". x y r": a dot. "# x y w h r": a box.
  // Waves run to the right, towards the sand. Wind has curled tails, tide always has the slope of the beach, people in the water have a water line.
  const I = {
    wave: "M2.75 4h3.5M4.5 4v16M2.75 20h3.5|M8.75 20C9.25 10.5 12 4 16.5 4c3 0 4.75 2.3 4.75 6-1.5-1.7-3-2-4.2-1.3-2.6 1.5-2 8.8 4.2 11.3z",
    sets: "M10 20C10.5 11 12.7 4.5 16.8 4.5c2.8 0 4.45 2.2 4.45 5.5-1.5-1.6-2.9-1.8-4-1.1-2.3 1.5-1.6 8.1 4 11.1z|M6.35 20C6.6 14 7.8 9.5 10 7M2.75 20c.2-4.5 1.2-8 3-10",
    swell: "M2.75 10c3 0 3.5-4 6.2-4s3.2 4 6.1 4 3.5-4 6.2-4|M2.75 17.5c3 0 3.5-4 6.2-4s3.2 4 6.1 4 3.5-4 6.2-4",
    left: "M3 12.25C9 12.25 14 10.25 16 3c.8 5 2 8.25 5 9.25|M20.75 18.25H3.25M6.25 15.25l-3 3 3 3",
    right: "M21 12.25C15 12.25 10 10.25 8 3c-.8 5-2 8.25-5 9.25|M3.25 18.25h17.5M17.75 15.25l3 3-3 3",
    both: "M3 12.25c5 0 8-3 9-9.25 1 6.25 4 9.25 9 9.25|M3.25 18.25h17.5M6.25 15.25l-3 3 3 3M17.75 15.25l3 3-3 3",
    peel: "M2.75 19.5h18.5C14 16.75 14.5 5 9 5 5.3 5 3 7.5 3 10.75c1.5-1.7 3.5-2 5-1 2.2 1.5 1.5 5-1.5 5.75",
    closeout: "M2.75 3.75h18.5|M6 7.25v5.25M4.5 11.25L6 12.75 7.5 11.25M12 7.25v5.25M10.5 11.25L12 12.75 13.5 11.25M18 7.25v5.25M16.5 11.25L18 12.75 19.5 11.25|M2.75 20.25c0-2.25 1.1-3.5 3.08-3.5s3.09 1.25 3.09 3.5c0-2.25 1.1-3.5 3.08-3.5s3.08 1.25 3.08 3.5c0-2.25 1.1-3.5 3.09-3.5s3.08 1.25 3.08 3.5",
    power: "M13.75 2.75L6.5 10.75h4.75L9.75 16.25l7.75-8h-5z|M2.75 20.25c1.5-1.3 3-1.3 4.6 0s3.1 1.3 4.65 0 3.1-1.3 4.65 0 3.1 1.3 4.6 0",
    wind: "M2.75 8.5h7.5a2.35 2.35 0 1 0-2.1-3.4|M2.75 12.5h15.25a3 3 0 1 0-2.7-4.3|M2.75 16.5h9.5a2.35 2.35 0 1 1-2.1 3.4",
    offshore: "M2.75 20C3.25 11.25 5.4 5 9 5c2.6 0 4 1.9 4 5-1.35-1.4-2.5-1.6-3.5-1C7.5 10.4 8 17.5 13 20z|M21.25 14.25h-6.5M17.5 11.25l-3 3 3 3",
    onshore: "M11 20c.5-8.75 2.65-15 6.25-15 2.6 0 4 1.9 4 5-1.35-1.4-2.5-1.6-3.5-1-2 1.4-1.5 8.5 3.5 11z|M2.75 14.25H8.5M5.75 11.25l3 3-3 3",
    crossshore: "M7.25 6.25a2.25 2.25 0 1 0-2.25 3h16M17.5 5.75L21 9.25l-3.5 3.5|M2.75 19.5c2.5 0 3.25-3.5 4.62-3.5s2.13 3.5 4.63 3.5 3.25-3.5 4.63-3.5 2.12 3.5 4.62 3.5",
    "tide-up": "M2.75 5c6 0 5 15 13 15h5.5|M10.75 14.5c1.1-1.5 2.4-1.5 3.5 0s2.4 1.5 3.5 0 2.4-1.5 3.5 0|M16.5 10.25V3.25M13.25 6.25L16.5 3l3.25 3.25",
    "tide-down": "M2.75 5c6 0 5 15 13 15h5.5|M10.75 14.5c1.1-1.5 2.4-1.5 3.5 0s2.4 1.5 3.5 0 2.4-1.5 3.5 0|M16.5 3v7M13.25 7l3.25 3.25L19.75 7",
    "tide-high": "M2.75 5c6 0 5 15 13 15h5.5|M8.75 8c1.2-1.5 2.97-1.5 4.17 0s2.97 1.5 4.17 0 2.97-1.5 4.16 0|M11 13.75c1-1.4 2.4-1.4 3.42 0s2.4 1.4 3.42 0 2.4-1.4 3.41 0",
    "tide-low": "M2.75 5c6 0 5 15 13 15h5.5|M12.25 16c.9-1.3 2.1-1.3 3 0s2.1 1.3 3 0 2.1-1.3 3 0",
    current: "M9.5 20.75c0-4.5 5-4.5 5-8.75 0-3.5-2.5-4-2.5-8.5|M8.5 6.75L12 3.25l3.5 3.5|M2.75 11.5c1.2-1.7 3-1.7 4.2 0M17.05 11.5c1.2-1.7 3-1.7 4.2 0M2.75 17c1.2-1.7 3-1.7 4.2 0M17.05 17c1.2-1.7 3-1.7 4.2 0",
    "crowd-1": ". 12 7.25 2.75|M7.5 16.5c.3-3 1.9-4.5 4.5-4.5s4.2 1.5 4.5 4.5|M2.75 20.25c1.5-1.3 3-1.3 4.6 0s3.1 1.3 4.65 0 3.1-1.3 4.65 0 3.1 1.3 4.6 0",
    "crowd-2": ". 7 7.75 2.5|. 17 7.75 2.5|M3 16.25c.2-2.9 1.6-4.25 4-4.25s3.8 1.35 4 4.25M13 16.25c.2-2.9 1.6-4.25 4-4.25s3.8 1.35 4 4.25|M2.75 20.25c1.5-1.3 3-1.3 4.6 0s3.1 1.3 4.65 0 3.1-1.3 4.65 0 3.1 1.3 4.6 0",
    "crowd-3": ". 12 5.5 2.5|. 5 8.5 2|. 19 8.5 2|M7.9 16.5c0-3.9 1.45-5.75 4.1-5.75s4.1 1.85 4.1 5.75M2.75 16.5c0-2 .6-3.25 1.8-3.75M21.25 16.5c0-2-.6-3.25-1.8-3.75|M2.75 20.25c1.5-1.3 3-1.3 4.6 0s3.1 1.3 4.65 0 3.1-1.3 4.65 0 3.1 1.3 4.6 0",
    paddle: "M2.75 15.75h15.5c1.3 0 2.3-.6 3-1.75|. 16.75 6 2.25|M4 12l8.5-2.75L16.75 12|M2.75 20.25c1.5-1.3 3-1.3 4.6 0s3.1 1.3 4.65 0 3.1-1.3 4.65 0 3.1 1.3 4.6 0",
    duckdive: "M2.75 9.5h4.5C7.75 5.75 9.7 3.25 13 3.25c2.7 0 4.25 1.7 4.25 4.25-1.4-.9-2.7-.7-3.25.4-.2.5-.2 1.1 0 1.6h7.25|M3.25 13.75c1.75 4.5 4.75 6.5 8.25 6.5 3.25 0 6-1.75 8-6M15.25 15.25l4.5-1.25 1.25 4.5",
    "waves-each": "o 7 8.25 2.75|M2.75 19.5c0-3.7 1.5-5.5 4.25-5.5s4.25 1.8 4.25 5.5|M14 19.5c.3-6.5 1.6-10 4.2-10 1.9 0 3.05 1.5 3.05 3.75-1-1-2-1.1-2.7-.7-1.5.9-1.1 5 2.7 6.95z",
    clock: "o 12 12 9|M12 6.75V12l3.5 2.25",
    car: "M5 11l1.5-4.4A2.3 2.3 0 0 1 8.7 5h6.6a2.3 2.3 0 0 1 2.2 1.6L19 11|M3.5 17v-3.5A2.5 2.5 0 0 1 6 11h12a2.5 2.5 0 0 1 2.5 2.5V17zM6 17v2.25M18 17v2.25|. 7.25 14 1|. 16.75 14 1",
    parking: "# 3.5 3.5 17 17 3.5|M9.75 16.75V7.5h2.9a2.9 2.9 0 0 1 0 5.8h-2.9",
    wetsuit: "M9.25 3.25L6.25 4.5C5.5 8 4.5 11.5 3.5 15l2.5.75L8 10.25l-.25 10.5h2.75L12 13.5l1.5 7.25h2.75L16 10.25l2 5.5 2.5-.75c-1-3.5-2-7-2.75-10.5l-3-1.25c-.4 1.2-1.4 1.75-2.75 1.75s-2.35-.55-2.75-1.75z",
    sunset: "M2.75 17.5h18.5|M7 17.5a5 5 0 0 1 10 0|M12 3v6M9 6.25L12 9.25l3-3|M4.5 10l1.3 1.3M19.5 10l-1.3 1.3|M8 21h8",
    sunrise: "M2.75 17.5h18.5|M7 17.5a5 5 0 0 1 10 0|M12 9.25v-6M9 6l3-3 3 3|M4.5 10l1.3 1.3M19.5 10l-1.3 1.3|M8 21h8",
    warning: "M10.4 4.4a1.85 1.85 0 0 1 3.2 0l7.3 12.85a1.85 1.85 0 0 1-1.6 2.75H4.7a1.85 1.85 0 0 1-1.6-2.75z|M12 9v4.5|. 12 16.75 1.15",
    info: "o 12 12 9|M12 11.25v5|. 12 7.9 1.15",
    check: "M4.25 12.5l5 5L19.75 7",
    rocks: "M8 15.75l1.25-7.25L13.75 4.25l4.75 2.75 1.75 8.75M3.25 15.75l1.75-4.25 3.5.5M13.75 4.25l-.25 5 2.75 2.25|M2.75 19.5c1.5-1.3 3-1.3 4.6 0s3.1 1.3 4.65 0 3.1-1.3 4.65 0 3.1 1.3 4.6 0",
    camera: "# 2.75 6 13 12 2.75|M15.75 11l5.5-3v8l-5.5-3",
    live: "# 2.75 6 13 12 2.75|M15.75 11l5.5-3v8l-5.5-3|. 9.25 12 2.25",
    map: "M3.25 6.75L9 4l6 2.75L20.75 4v13.25L15 20l-6-2.75L3.25 20zM9 4v13.25M15 6.75V20",
    cube: "M12 2.9l8 4.55v9.1l-8 4.55-8-4.55v-9.1zM4 7.45L12 12l8-4.55M12 12v9.1",
    hospital: "M5 20.5V5.5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v15M2.75 20.5h18.5|M12 7v5.5M9.25 9.75h5.5|M10 20.5v-4h4v4",
    thermometer: "M14.5 13.25v-8a2.5 2.5 0 0 0-5 0v8a4.25 4.25 0 1 0 5 0z|M12 9.5v7|. 12 16.7 1.6",
    rain: "M7.25 14.5a4 4 0 0 1-.4-8 5.4 5.4 0 0 1 10.4 1.1 3.5 3.5 0 0 1 .25 6.9z|M8 18l-1 2.75M12.5 18l-1 2.75M17 18l-1 2.75",
    phone: "M6 3.75h2.5a1.5 1.5 0 0 1 1.45 1.1l.8 2.9a1.5 1.5 0 0 1-.4 1.45L9 10.55a13 13 0 0 0 4.45 4.45l1.35-1.35a1.5 1.5 0 0 1 1.45-.4l2.9.8a1.5 1.5 0 0 1 1.1 1.45V18A2.25 2.25 0 0 1 18 20.25 14.25 14.25 0 0 1 3.75 6 2.25 2.25 0 0 1 6 3.75z",
    list: "M9 6h11.75M9 12h11.75M9 18h11.75|. 4.25 6 1.25|. 4.25 12 1.25|. 4.25 18 1.25",
    minus: "M4.5 12h15",
    close: "M6 6l12 12M18 6L6 18",
    "chevron-down": "M5.5 8.75L12 15.25l6.5-6.5",
    "chevron-right": "M8.75 5.5L15.25 12l-6.5 6.5",
    "chevron-left": "M15.25 5.5L8.75 12l6.5 6.5",
    "arrow-right": "M3.5 12h17M14 5.5l6.5 6.5-6.5 6.5",
    "arrow-up": "M12 20.5v-17M5.5 10L12 3.5l6.5 6.5",
    external: "M14 3.5h6.5V10M20.5 3.5L11 13|M18 14v4a2.5 2.5 0 0 1-2.5 2.5H6A2.5 2.5 0 0 1 3.5 18V8.5A2.5 2.5 0 0 1 6 6h4",
    users: "o 9 8 3.75|M2.75 20c.4-3.7 2.7-5.5 6.25-5.5s5.85 1.8 6.25 5.5|M15.5 4.4a3.75 3.75 0 0 1 0 7.2M18 14.9c1.9.8 3 2.5 3.25 5.1",
    edit: "M3.75 20.25l1-4.75L16 4.25a2 2 0 0 1 2.85 0l.9.9a2 2 0 0 1 0 2.85L8.5 19.25z|M13.5 6.75l3.75 3.75",
    calendar: "# 3.5 5 17 15.5 2.75|M3.5 10h17M8 3v4M16 3v4",
    play: "M7 5.2v13.6a1 1 0 0 0 1.5.85l11.2-6.8a1 1 0 0 0 0-1.7L8.5 4.35A1 1 0 0 0 7 5.2z",
    pause: "# 5.5 4 4 16 1.25|# 14.5 4 4 16 1.25",
    expand: "M14.5 3.5h6v6M20.5 3.5L14 10M9.5 20.5h-6v-6M3.5 20.5L10 14",
    star: "M12 3l2.75 5.7 6.25.85-4.55 4.35 1.1 6.2L12 17.1 6.45 20.1l1.1-6.2L3 9.55l6.25-.85z",
    moon: "M20.25 14A8.6 8.6 0 1 1 10 3.75 7 7 0 0 0 20.25 14z",
    sun: "o 12 12 4|M12 2.75v2M12 19.25v2M2.75 12h2M19.25 12h2M5.45 5.45l1.45 1.45M17.1 17.1l1.45 1.45M5.45 18.55l1.45-1.45M17.1 6.9l1.45-1.45",
    home: "M4 10.25L12 3.75l8 6.5V18a2.25 2.25 0 0 1-2.25 2.25H6.25A2.25 2.25 0 0 1 4 18z|M9.5 20.25V14.5h5v5.75",
    share: "M12 14.5v-11M8 7.25l4-3.75 4 3.75|M8 10.75H6.75A2.25 2.25 0 0 0 4.5 13v5.25a2.25 2.25 0 0 0 2.25 2.25h10.5a2.25 2.25 0 0 0 2.25-2.25V13a2.25 2.25 0 0 0-2.25-2.25H16",
    layers: "M12 3.5l9 4.5-9 4.5L3 8z|M3 12.25l9 4.5 9-4.5|M3 16.5L12 21l9-4.5",
  };

  // Boards seen from above, 1 unit = 1 cm, all tails on the same line: foam 8'0" x 23 1/4, longboard 9'0" x 22 3/4, hybrid 6'6" x 21 1/4, fish 5'8" x 21, shortboard 6'0" x 18 3/4.
  // Outlines run through typical widths 12" from nose and tail (shortboard 11 1/2 and 14 1/4, fish 15 1/2 and 17, hybrid 16 1/4 and 15 1/4, longboard 17 1/4 and 15, foam 18 1/4 and 17).
  const BOARD = {
    foam: "M36 36.2C47.6 36.2 55 45.9 59.2 66.6 65 95.6 65.5 123.9 65.5 158.1 65.5 205.8 61.1 233.5 57.6 249.5 55.1 260.7 52.1 270.7 50.8 274.4Q48.7 280 42.7 280H29.3Q23.3 280 21.2 274.4C19.9 270.7 16.9 260.7 14.4 249.5 10.9 233.5 6.5 205.8 6.5 158.1 6.5 123.9 7 95.6 12.8 66.6 17 45.9 24.4 36.2 36 36.2z",
    longboard: "M36 5.7C46.4 5.7 53.9 16 57.9 36.2 63.6 64.6 64.9 107.3 64.9 140.3 64.9 201 59.6 231.6 55 249.5 52.6 259.2 49.4 269.4 46.2 276.8Q44.9 280 41.4 280H30.6Q27.1 280 25.8 276.8C22.6 269.4 19.4 259.2 17 249.5 12.4 231.6 7.1 201 7.1 140.3 7.1 107.3 8.4 64.6 14.1 36.2 18.1 16 25.6 5.7 36 5.7z",
    hybrid: "M36 81.9C45.4 81.9 52 92.7 56.6 112.4 61 130.8 63 152.9 63 178.4 63 199.8 61.1 227.7 55.4 249.5 52.5 260.6 46 280 36 280C26 280 19.5 260.6 16.6 249.5 10.9 227.7 9 199.8 9 178.4 9 152.9 11 130.8 15.4 112.4 20 92.7 26.6 81.9 36 81.9z",
    fish: "M36 107.3C43.2 114.2 50.7 124 55.7 137.8 60.3 150.3 62.7 165.6 62.7 187.3 62.7 194.1 62.5 219.5 57.6 249.5 56 259.6 53.9 269.7 51.2 280C45.4 278.4 39 272.9 36 267C33 272.9 26.6 278.4 20.8 280C18.1 269.7 16 259.6 14.4 249.5 9.5 219.5 9.3 194.1 9.3 187.3 9.3 165.6 11.7 150.3 16.3 137.8 21.3 124 28.8 114.2 36 107.3z",
    shortboard: "M36 97.1C41.4 105.7 46.5 115.8 50.6 127.6 57.8 148.3 59.8 168.7 59.8 187.3 59.8 193.7 59.6 225.3 54.1 249.5 51.2 262.1 47.2 272 44.5 277.2Q43 280 39.8 280H32.2Q29 280 27.5 277.2C24.8 272 20.8 262.1 17.9 249.5 12.4 225.3 12.2 193.7 12.2 187.3 12.2 168.7 14.2 148.3 21.4 127.6 25.5 115.8 30.6 105.7 36 97.1z",
  };
  // Parts: "M..." a line, "~" in front: with a light fill, "^": only the light fill, "-": fainter. Lines keep their width at any size.
  const line = d => { const m = "~^-".includes(d[0]) ? d[0] : "", q = m ? d.slice(1) : d;
    return (m === "~" || m === "^" ? `<path d="${q}" fill="currentColor" fill-opacity=".1" stroke="none"/>` : "") + (m === "^" ? "" :
      `<path d="${q}" vector-effect="non-scaling-stroke"${m === "-" ? ' opacity=".6"' : ""}/>`); };
  const lines = (...d) => d.map(line).join("");
  const limbs = (d, w = 4.5) => `<path d="${d}" stroke-width="${w}"/>`;                    // people: this line grows with the drawing
  const fin = (x, y, len, lean = 0) => { const s = k => `M${36 + k * x} ${y}l${k * lean} ${-len}`; return x ? s(1) + s(-1) : s(1); };
  const board = (k, ...more) => ["0 0 72 286", lines("~" + BOARD[k], ...more)];

  // Two feet on a board that points to the right, seen from above. Regular: left foot in front, toes to the right of the way you go.
  const SOLE = "M-5.2-5.4C-5.3-8.6-2.8-9.4.2-8.8 3.6-8 6-5.8 5.9-2 5.8 2 4.8 5 4.7 8.6 4.6 12 3 13.8.5 13.8-2.3 13.8-3.9 11.9-3.7 8.9-3.5 5.6-2.4 3.7-3 .7-3.4-1.6-5.1-3-5.2-5.4z";
  const TOES = [[-3.4, -12, 2.3], [.7, -12.1, 1.6], [3.7, -10.9, 1.5], [6, -9, 1.35], [7.6, -6.6, 1.2]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}"/>`).join("");
  const foot = (x, y, turn, left) => `<g transform="translate(${x} ${y}) rotate(${turn}) scale(${left ? -1.25 : 1.25} 1.25)" fill="currentColor" stroke="none"><path d="${SOLE}"/>${TOES}</g>`;
  const LET = {L: "v15h8", R: "v15m0-15h5a4.1 4.1 0 0 1 0 8.2h-5m4.5 0l5 6.8"};
  const stance = goofy => ["0 0 200 60", `<g transform="matrix(0 1 -1 0 288.5 -6)">${lines("~" + BOARD.shortboard)}</g>` +
    foot(48, 30, goofy ? 6 : 174, goofy) + foot(138, 30, goofy ? 35 : 145, !goofy) + limbs(`M71 22.5${LET[goofy ? "L" : "R"]}M108 22.5${LET[goofy ? "R" : "L"]}`, 3)];

  // How many rows of white water you get past before your arms are empty
  const ROW = x => `M${x + 27} 50c-.8-17-5-31-14-31-6.5 0-10.5 5-10.5 13 3-3.5 6.2-4.2 8.7-2.6 4.8 3.2 3.8 15-7.2 20.6z`;
  const paddle = n => ["0 0 200 72", lines("M4 50h44c5 0 8.5-1.5 11-5.5") + limbs("M9 41l24-8 12 8.5") + `<circle cx="45" cy="25" r="6.5" fill="currentColor" stroke="none"/>` +
    [0, 1, 2].map(i => i < n ? line("~" + ROW(68 + i * 42)) : `<g opacity=".3">${line(ROW(68 + i * 42))}</g>`).join("") +
    lines(`M62 56${"q21 20 42 0".repeat(n)}m-8.5 1l8.5-1 .5 8.5`)];

  // Waves at one scale, 1 unit = 2.7 cm: the person is 1.75 m, the waves about 0.6, 1.75 and 3 m
  const man = (x, y, on = "") => `<g transform="translate(${x} ${y})"><circle cy="-59" r="6.5" fill="currentColor" stroke="none"/>${limbs("M0-46V-26M0-26L-7-1M0-26L7-1M-12-31L0-45 12-31" + on)}</g>`;
  const BOARD_UNDER = "M-24 1C-8 5 12 5 27-2";
  const level = (wave, more) => ["0 0 200 156", lines("^" + wave + "V152H4z", wave) + more];

  const A = {
    "board-foam": board("foam", "-M36 45V271", fin(18.5, 247, 11, 1), fin(0, 267, 11)),
    "board-longboard": board("longboard", "-M36 6V280", fin(0, 256, 22)),
    "board-hybrid": board("hybrid", "-M36 82V280", fin(14, 247, 11, 1.2), fin(0, 266, 13)),
    "board-fish": board("fish", "-M36 108V267", fin(14.5, 264, 22, 1.5)),
    "board-shortboard": board("shortboard", "-M36 98V280", fin(13, 249, 11, 1.2), fin(0, 269, 11)),
    "stance-regular": stance(false), "stance-goofy": stance(true),
    "paddle-building": paddle(1), "paddle-normal": paddle(2), "paddle-strong": paddle(3),
    "level-beginner": level("M4 118c4-10 9-9 13-14 4-8 14-9 19-4 5-6 16-5 19 1 6-3 13 1 14 7 6 0 9 4 11 10h116", lines("-M4 152h192", "-M27 108c3-3 7-3 10 0M48 103c3-3 7-3 10 0") + man(136, 151)),
    "level-intermediate": level("M4 118C40 118 62 105 79 89 87 81 95 76.5 103 76.5c4 0 5 2.5 4.5 6C105 101 114 118 142 118h54", man(160, 114, BOARD_UNDER)),
    "level-advanced": level("M4 118C44 118 64 97 80 73 88 61 96 52.5 104 52.5c4 0 5 3 4.5 7C106 85 116 118 146 118h50", man(160, 114, BOARD_UNDER)),
    "level-expert": level("M4 118C40 112 44 8 104 8c34 0 54 28 54 66-14-30-30-44-48-42-34 4-26 86 34 86h52", man(122, 110, BOARD_UNDER)),
  };

  const esc = s => String(s).replace(/[&<>"]/g, c => "&#" + c.charCodeAt(0) + ";");
  const part = p => {
    const n = p.slice(2).split(" ");
    return p[0] === "o" ? `<circle cx="${n[0]}" cy="${n[1]}" r="${n[2]}"/>`
      : p[0] === "." ? `<circle cx="${n[0]}" cy="${n[1]}" r="${n[2]}" fill="currentColor" stroke="none"/>`
      : p[0] === "#" ? `<rect x="${n[0]}" y="${n[1]}" width="${n[2]}" height="${n[3]}" rx="${n[4]}"/>`
      : `<path d="${p}"/>`;
  };
  const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  const icon = (name, size = 20, title = "") => !has(I, name) ? "" :
    `<svg class="ic ic-${name}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" ${title ? 'role="img"' : 'aria-hidden="true"'}>${title ? `<title>${esc(title)}</title>` : ""}${I[name].split("|").map(part).join("")}</svg>`;
  icon.names = Object.keys(I);
  // attrs: {width, height, class, style, title, ...}. All boards share one viewBox, so equal heights keep their true lengths.
  icon.art = (name, attrs = {}) => {
    if (!has(A, name)) return "";
    const {title = "", class: cls = "", ...rest} = attrs || {};
    return `<svg class="art art-${name}${cls ? " " + esc(cls) : ""}" viewBox="${A[name][0]}" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" ${title ? 'role="img"' : 'aria-hidden="true"'}${Object.entries(rest).map(([k, v]) => ` ${k}="${esc(v)}"`).join("")}>${title ? `<title>${esc(title)}</title>` : ""}${A[name][1]}</svg>`;
  };
  icon.art.names = Object.keys(A);
  return icon;
})();
if (typeof module !== "undefined") module.exports = {icon};
