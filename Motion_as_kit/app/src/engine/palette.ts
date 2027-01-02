import { hexToLinear } from './util';
import { EPISODE } from './episode';

// The whole video lives in a restrained palette: a ground, a raised ground, two greys, the type colour,
// and one signal colour (with a hotter core and a deeper shadow), plus one rare accent. Each episode
// picks a theme (episode.json → "theme"); the slot names stay the same, so plates never change.
// `halation` is the film-halation tint around highlights (post.ts).
const THEMES = {
  // pdoom-video's own: ink, bone and hazard orange (the 2026-10-03 magpie video)
  signal: {
    ink: '#0A0A0B', ink2: '#151517', graphite: '#5E5B57', ash: '#9C978F', bone: '#EEE9DF',
    signal: '#FF4D12', ember: '#FF8A3D', blood: '#C21D0B', acid: '#D8FF3C', halation: [1.0, 0.18, 0.04],
  },
  // blueprint: deep navy drafting sheet, pale-blue type, electric cyan pen, amber for what can be had back
  blueprint: {
    ink: '#07131F', ink2: '#0D2032', graphite: '#47627C', ash: '#8FA8C0', bone: '#E7F0F8',
    signal: '#2FD3FF', ember: '#B6F2FF', blood: '#1679A8', acid: '#FFB23F', halation: [0.1, 0.55, 1.0],
  },
  // pop: warning-yellow paper, black ink, hot pink (plates set `paper` so the ground is the bone colour)
  pop: {
    ink: '#111111', ink2: '#1C1C1C', graphite: '#3B3B3B', ash: '#5E5A4E', bone: '#FFD83D',
    signal: '#FF2E63', ember: '#FF8FB0', blood: '#D1124A', acid: '#00B3FF', halation: [1.0, 0.1, 0.35],
  },
  // scope: an oscilloscope in a dark studio: green-black glass, phosphor-mint trace, VU amber for warnings
  scope: {
    ink: '#050907', ink2: '#0C1611', graphite: '#33503F', ash: '#87A596', bone: '#E9F3EC',
    signal: '#38F59A', ember: '#C4FFE2', blood: '#0B8A55', acid: '#FFB43C', halation: [0.2, 1.0, 0.55],
  },
  // riso: risograph print: cream stock, soft black, fluorescent pink and riso blue (plates set `paper`)
  riso: {
    ink: '#16130F', ink2: '#24201B', graphite: '#4A433B', ash: '#7D746A', bone: '#F4ECDC',
    signal: '#FF3EA5', ember: '#FF9ED0', blood: '#D2177C', acid: '#2A4BFF', halation: [1.0, 0.3, 0.7],
  },
  // collage: a documentary desk: warm paper, black type, red marker, blue ballpoint (plates set `paper`)
  collage: {
    ink: '#1C1915', ink2: '#2C2721', graphite: '#665C52', ash: '#9C9183', bone: '#EAE0CC',
    signal: '#D2302A', ember: '#F07A5C', blood: '#9A1C15', acid: '#2E5EA6', halation: [1.0, 0.45, 0.25],
  },
  // glitch: a dark screen with RGB-split type: off-white, hot red and cyan
  glitch: {
    ink: '#07070A', ink2: '#121218', graphite: '#3A3A48', ash: '#8A8A9A', bone: '#F4F3EE',
    signal: '#FF2D55', ember: '#FF8FA6', blood: '#B3123A', acid: '#00E1FF', halation: [1.0, 0.2, 0.4],
  },
  // kraft: a garage-gym desk: kraft-paper brown, black type, red marker, chalk white, lime highlighter
  kraft: {
    ink: '#1A1714', ink2: '#2B2520', graphite: '#5E5246', ash: '#8F7E69', bone: '#C9A97F',
    signal: '#D2302A', ember: '#F07A5C', blood: '#9A1C15', acid: '#2E5EA6', halation: [1.0, 0.5, 0.25],
  },
  // court: electric-blue sports paper, chalk-white type, lime and hot pink (plates set `paper`)
  court: {
    ink: '#0B1230', ink2: '#16204A', graphite: '#3A4A8C', ash: '#AFC0FF', bone: '#2448F0',
    signal: '#C6F432', ember: '#E4FF8A', blood: '#FF3D7F', acid: '#FFFFFF', halation: [0.6, 0.8, 1.0],
  },
  // comic: a motion comic on newsprint: black ink, comic red, yellow, blue, green (plates set `paper`)
  comic: {
    ink: '#121212', ink2: '#1E1E1E', graphite: '#4A4A4A', ash: '#8C8C8C', bone: '#F6EEDC',
    signal: '#E5322B', ember: '#FFD21F', blood: '#1F5FD1', acid: '#18A558', halation: [1.0, 0.6, 0.3],
  },
  // chat: a messaging screen: pale grey-blue, blue bubbles, white bubbles, a pink reaction (plates set `paper`)
  chat: {
    ink: '#0E1116', ink2: '#1B2028', graphite: '#5B6472', ash: '#9AA3B2', bone: '#E9EDF4',
    signal: '#2F7CF6', ember: '#8FB8FF', blood: '#FF4D6D', acid: '#21C063', halation: [0.6, 0.8, 1.0],
  },
  // keynote: a dark keynote stage: deep navy, white type, presentation orange, violet and teal (plates set `paper` for the stage shader)
  keynote: {
    ink: '#070914', ink2: '#12162B', graphite: '#3B4372', ash: '#A3ABD1', bone: '#0B0F24',
    signal: '#FF5B3A', ember: '#FFB37A', blood: '#7B5CFF', acid: '#2ED3C0', halation: [1.0, 0.55, 0.4],
  },
  // retro: a 90s desktop: teal wallpaper, grey bevelled windows, navy title bars (plates set `paper`)
  retro: {
    ink: '#000000', ink2: '#1A1A1A', graphite: '#808080', ash: '#C0C0C0', bone: '#008080',
    signal: '#000080', ember: '#FFFF00', blood: '#FF0000', acid: '#00C000', halation: [0.5, 0.9, 0.9],
  },
  // viewport: a CAD app's 3D viewport: graphite gradient, a perspective grid, shaded parts with dark edges,
  // printer orange, selection blue, check green (plates set `paper` for the viewport shader)
  viewport: {
    ink: '#0D1117', ink2: '#161C25', graphite: '#2B3442', ash: '#8E9AAD', bone: '#141A23',
    signal: '#FF7A1A', ember: '#FFC24B', blood: '#3D8BFF', acid: '#36D399', halation: [1.0, 0.6, 0.3],
  },
  // manual: a flat-pack assembly manual: white paper, black line drawings, numbered steps, a yellow and blue
  // accent (plates set `paper`)
  manual: {
    ink: '#111111', ink2: '#2A2A2A', graphite: '#9A9A9A', ash: '#D6D6D6', bone: '#FAFAF7',
    signal: '#0058A3', ember: '#FFDA1A', blood: '#E4312B', acid: '#1E9E5A', halation: [0.9, 0.9, 1.0],
  },
  // swiss: editorial motion design: warm paper, black grotesk, one vermilion accent (plates set `paper`)
  swiss: {
    ink: '#121212', ink2: '#2A2A2A', graphite: '#9A958C', ash: '#D9D3C7', bone: '#EFEBE3',
    signal: '#F23A1D', ember: '#FFB23A', blood: '#121212', acid: '#2E7D5B', halation: [1.0, 0.7, 0.6],
  },
  // quiz: a TV quiz-show stage: indigo, gold panels, orange lock, green right (plates set `paper`)
  quiz: {
    ink: '#05030F', ink2: '#0B1640', graphite: '#22307A', ash: '#B7B3D8', bone: '#1A1046',
    signal: '#FFC94A', ember: '#F28C18', blood: '#F23A1D', acid: '#2FBF71', halation: [1.0, 0.85, 0.5],
  },
  // cinema: a director's monitor on a film set: near-black stage, tungsten amber, REC red (plates set `paper`)
  cinema: {
    ink: '#0B0B0C', ink2: '#141416', graphite: '#2A2A2E', ash: '#9A9AA2', bone: '#101012',
    signal: '#F5B342', ember: '#FFD08A', blood: '#FF3B30', acid: '#3E8E9A', halation: [1.0, 0.75, 0.45],
  },
  // sketchbook: an artist's sketchbook: cream paper, graphite pencil, watercolour washes (plates set `paper`)
  sketchbook: {
    ink: '#3A3A40', ink2: '#5A5A62', graphite: '#8A8A92', ash: '#C9C4B8', bone: '#F4EFE4',
    signal: '#E06A4A', ember: '#F2B84B', blood: '#4A7FB5', acid: '#6BA368', halation: [1.0, 0.9, 0.8],
  },
  // axon: the skill's own minimal-dark diagrams: a dark drafting canvas, hairlines, one coral accent, a blue for
  // requests (plates set `paper` for the canvas shader)
  axon: {
    ink: '#0B0E13', ink2: '#121720', graphite: '#283040', ash: '#8A94A6', bone: '#0B0E13',
    signal: '#FF6A45', ember: '#FFB199', blood: '#5B8CFF', acid: '#E8EDF4', halation: [1.0, 0.5, 0.35],
  },
  // artboard: a design tool's light canvas: grey board, white frames, ink, selection blue, coral (plates set `paper`)
  artboard: {
    ink: '#1E1E1E', ink2: '#2C2C2C', graphite: '#8C8C8C', ash: '#B9BEC7', bone: '#F2F2F2',
    signal: '#0D99FF', ember: '#7CC4FF', blood: '#FF6A45', acid: '#14B8A6', halation: [0.8, 0.9, 1.0],
  },
  // sat: a spy-satellite sensor feed: a night globe, cyan HUD, sensor modes recolour per scene (plates set `paper`)
  sat: {
    ink: '#03070D', ink2: '#0A1420', graphite: '#1E3448', ash: '#7FA6C4', bone: '#03070D',
    signal: '#3BE8FF', ember: '#B8F6FF', blood: '#FF3B30', acid: '#B4FF6E', halation: [0.4, 0.85, 1.0],
  },
  // dossier: a classified file on a desk: manila folders, typewritten pages, red stamps, satellite prints (plates set `paper`)
  dossier: {
    ink: '#1C1A17', ink2: '#2A2622', graphite: '#6E665B', ash: '#B9AE98', bone: '#E7D8B5',
    signal: '#C8102E', ember: '#F2A900', blood: '#7A0A1C', acid: '#2E5EA6', halation: [1.0, 0.5, 0.4],
  },
  // bench: a profiler on a lab bench: near-black blue ground, graph paper, mono readouts; signal orange for what is
  // slow, amber, pink-red for what is removed, green for what is verified (plates set `paper` for the bench shader)
  bench: {
    ink: '#0B0E12', ink2: '#131820', graphite: '#2B3340', ash: '#8B96A6', bone: '#EEF2F7',
    signal: '#FF5C1A', ember: '#FFB020', blood: '#FF4D6A', acid: '#35E08A', halation: [1.0, 0.45, 0.2],
  },
  // sonar: a descent through the deep sea: abyss black-teal, sonar teal pings, caustic light from above, sodium amber for warnings
  // and what is deep (plates set `paper` for the water shader)
  sonar: {
    ink: '#03090F', ink2: '#071A24', graphite: '#17414F', ash: '#6B9DAA', bone: '#DDF6F4',
    signal: '#1BE0C6', ember: '#A8FFF1', blood: '#0B6E7A', acid: '#FFB347', halation: [0.15, 0.85, 0.8],
  },
  // flap: a split-flap departure board: charcoal flaps, warm-white characters, amber header, green ON TIME, red DELAYED (plates set `paper`)
  flap: {
    ink: '#0D0E10', ink2: '#1A1B1F', graphite: '#3A3C42', ash: '#8E8F96', bone: '#F4EDE0',
    signal: '#FFB300', ember: '#FFD866', blood: '#FF4D3D', acid: '#38D977', halation: [1.0, 0.7, 0.3],
  },
  // vhs: a CCTV / VHS camcorder wall: cold grey-blue phosphor, burned-in timecode, REC red, OSD yellow and green (plates set `paper`)
  vhs: {
    ink: '#07090B', ink2: '#10161A', graphite: '#3B4650', ash: '#9AA7B0', bone: '#E8EEF0',
    signal: '#FF2D2D', ember: '#FFD84A', blood: '#8A0F18', acid: '#6DFFB0', halation: [1.0, 0.3, 0.3],
  },
  // lens: a microscope slide: a bright transmitted-light field inside a dark eyepiece, eosin pink and hematoxylin purple stains,
  // fluorescent green (plates set `paper` for the field shader)
  lens: {
    ink: '#0B1020', ink2: '#141B33', graphite: '#3A476E', ash: '#A8B3D6', bone: '#F3F0FA',
    signal: '#E6368F', ember: '#FF9AC8', blood: '#7A1F6B', acid: '#31D6B0', halation: [0.9, 0.5, 0.9],
  },
  // foil: a trading-card pack on a dark plum table: cream card stock, gold foil, hot-pink and teal holographic glints (plates set `paper`)
  foil: {
    ink: '#0F0A18', ink2: '#1B1328', graphite: '#4B3B6B', ash: '#B8A9D9', bone: '#FBF4E6',
    signal: '#FF4FA3', ember: '#FFC857', blood: '#C2185B', acid: '#3FE0D0', halation: [1.0, 0.6, 0.8],
  },
  // aurora: frosted glass over an aurora-gradient wallpaper: deep indigo ground, violet, pink and mint light (plates set `paper`)
  aurora: {
    ink: '#0A0B1E', ink2: '#15173A', graphite: '#4A4F8F', ash: '#B5BCF0', bone: '#F4F6FF',
    signal: '#7B61FF', ember: '#FFA6F6', blood: '#FF5FA2', acid: '#3BF0C0', halation: [0.7, 0.7, 1.0],
  },
  // voxel: a voxel diorama at a pastel sunrise: indigo shadows, coral, butter yellow, mint, cream clouds (plates set `paper` for the sky shader)
  voxel: {
    ink: '#241B3A', ink2: '#33264F', graphite: '#6B5B95', ash: '#C7B8E6', bone: '#FFF4E6',
    signal: '#FF7B54', ember: '#FFD166', blood: '#C9485B', acid: '#6EE7D8', halation: [1.0, 0.7, 0.5],
  },
  // papercut: layers of cut paper with soft shadows: dusk-blue sheets, gold light, rose and ice-blue accents (plates set `paper`)
  papercut: {
    ink: '#14213D', ink2: '#1F3260', graphite: '#4F6BA8', ash: '#9DB4E0', bone: '#F7F3EA',
    signal: '#FCA311', ember: '#FFD27A', blood: '#E5446D', acid: '#7BDFF2', halation: [1.0, 0.85, 0.6],
  },
  // strata: strata: a laser-cut plywood topographic model on a night workbench: birch layers, charred cut edges, lime status-LED nodes
  strata: {
    ink: '#0B1115', ink2: '#121B21', graphite: '#38474D', ash: '#8E9FA3', bone: '#F2E6CC',
    signal: '#B8F53A', ember: '#F4FFB5', blood: '#FF5A36', acid: '#47D9FF', halation: [0.85, 1.0, 0.35],
  },
  // transit: transit: a metro-line diagram on warm paper with a punched ticket: navy ink, signal orange, line yellow, blue and red (plates set paper)
  transit: {
    ink: '#101624', ink2: '#1B2438', graphite: '#566074', ash: '#9AA2B1', bone: '#F3EEE3',
    signal: '#FF4A28', ember: '#FFB627', blood: '#D61F3F', acid: '#1E63FF', halation: [1.0, 0.45, 0.25],
  },
  // zenith: a planetarium dome at night: blue-black sky, starlight-white type, warm star-gold accent, dusk-orange horizon, night-vision red for cautions, ice-blue for guides (the Stellarium video)
  zenith: {
    ink: '#02040C', ink2: '#070D20', graphite: '#1B2644', ash: '#7E8DB0', bone: '#EDF2FF',
    signal: '#FFC76B', ember: '#FF7A45', blood: '#E0344F', acid: '#7FE7FF', halation: [0.55, 0.65, 1.0],
  },
  // planisphere: a brass-and-paper star wheel (planisphere) on a dark desk under a warm lamp: cream stock, navy ink, vermilion, brass, verdigris (the Stellarium Short; plates set paper for the chart discs)
  planisphere: {
    ink: '#0B0F1E', ink2: '#1B2547', graphite: '#4B5170', ash: '#A89C80', bone: '#F1E7CF',
    signal: '#D4492A', ember: '#E2A93B', blood: '#8E2433', acid: '#2F8F8A', halation: [1.0, 0.78, 0.5],
  },
  // beam: beam: a game table in a dark room lit only by a ceiling projector (the TableTop Beamer video): blue-black room, projector-white light, fire orange, hot gold cores, calibration mint
  beam: {
    ink: '#06070B', ink2: '#0F131B', graphite: '#3C4452', ash: '#97A1B3', bone: '#F4EFE4',
    signal: '#FF6B1F', ember: '#FFC768', blood: '#A5280F', acid: '#34E7A9', halation: [1.0, 0.42, 0.1],
  },
  // arcana: arcana: the projector's-eye view of a battlemap, light on pure black (the TableTop Beamer Short): arcane-fog violet, template cyan, moon-white type
  arcana: {
    ink: '#020207', ink2: '#0B0A1C', graphite: '#3A3560', ash: '#A29DCB', bone: '#F2EEFF',
    signal: '#8B5CFF', ember: '#C9B6FF', blood: '#4B22C9', acid: '#27F1FF', halation: [0.55, 0.3, 1.0],
  },
  // slate: slate: a chalkboard in a dark lecture hall: green-black slate, chalk white, yellow chalk for the contract, mint for the proof, red chalk for the crash (Rattle video)
  slate: {
    ink: '#14201D', ink2: '#1D2C28', graphite: '#4B5E58', ash: '#9DB0A8', bone: '#F1EEDF',
    signal: '#F4C84E', ember: '#FFE49A', blood: '#FF6B5B', acid: '#8BE8C2', halation: [0.95, 0.85, 0.55],
  },
  // thermal: thermal: a till receipt on a dark counter: thermal-paper white, black print, red PAID stamp, proof green (Rattle Short)
  thermal: {
    ink: '#121314', ink2: '#1C1E20', graphite: '#5A5D60', ash: '#A3A5A2', bone: '#F2EFE7',
    signal: '#E5392B', ember: '#FF8A5B', blood: '#A8261C', acid: '#1F8A6B', halation: [1.0, 0.55, 0.35],
  },
  // isocity: isometric night city on a floating baseplate: indigo ink, cool bone, cyan data packets, amber windows, mint = sandboxed/ready, red = hostile; cool bloom
  isocity: {
    ink: '#060A14', ink2: '#0C1426', graphite: '#1B2745', ash: '#7A88B0', bone: '#EAF0FF',
    signal: '#3FD7FF', ember: '#FFB347', blood: '#FF4D6A', acid: '#8CFFB4', halation: [0.25, 0.65, 1.0],
  },
  // brutal: brutalist poster: raw concrete, black rules, hazard orange, acid-yellow pills, red stamps; warm halation
  brutal: {
    ink: '#0E0E0D', ink2: '#1A1A18', graphite: '#4A4944', ash: '#A29E94', bone: '#E8E4D8',
    signal: '#FF5A1F', ember: '#FFC21A', blood: '#E5251B', acid: '#D4FF3A', halation: [1.0, 0.45, 0.15],
  },
  // stacks: stacks: a library at night: green-black shelves, parchment, brass lamp light, mint for what is proven, stamp red for the catch (Magnitude video; plates set paper only for index cards)
  stacks: {
    ink: '#08110E', ink2: '#0E1C17', graphite: '#2C3A33', ash: '#8E9C8F', bone: '#F2E8D0',
    signal: '#F0B03C', ember: '#FFDB8C', blood: '#C8463A', acid: '#72D8A6', halation: [1.0, 0.72, 0.36],
  },
  // broadsheet: broadsheet: a bold newspaper EXTRA: newsprint cream, black ink, masthead red, highlighter yellow, blue ballpoint for the grid (Magnitude Short; plates set paper)
  broadsheet: {
    ink: '#141311', ink2: '#1F1D1A', graphite: '#4A463F', ash: '#8C8578', bone: '#F3ECDC',
    signal: '#E1352B', ember: '#FF8A1F', blood: '#A8231B', acid: '#FFE14A', halation: [1.0, 0.45, 0.2],
  },
  // filament: filament: a maker's bench at night (the SolidCraft video): near-black desk, label-white type, PETG teal for the part, bright aqua cores, deep teal shadow, hot-end orange as the rare accent
  filament: {
    ink: '#0C0D0F', ink2: '#15171B', graphite: '#3B4047', ash: '#8C9299', bone: '#EFEBE0',
    signal: '#19B3B8', ember: '#8DF0EA', blood: '#0B6C73', acid: '#FF7A1F', halation: [1.0, 0.55, 0.25],
  },
  // stencil: stencil: industrial work-order graphics (the SolidCraft Short): hazard yellow on black, steel greys, alarm red for the catch, PETG teal for the part
  stencil: {
    ink: '#0E0E0C', ink2: '#1A1A17', graphite: '#44443F', ash: '#9B9A92', bone: '#F4F1E6',
    signal: '#FFD21F', ember: '#FFE98A', blood: '#E5322D', acid: '#19B3B8', halation: [1.0, 0.8, 0.25],
  },
  // inkwell: inkwell: cream print stock, ink black, the three demo inks cobalt / coral / lagoon with tangerine drops (Cinetic video; plates set paper)
  inkwell: {
    ink: '#141219', ink2: '#23202B', graphite: '#4D475A', ash: '#8D879A', bone: '#F5F0E4',
    signal: '#1C4FD9', ember: '#FF6B1F', blood: '#D93A2B', acid: '#0F9D86', halation: [1.0, 0.45, 0.2],
  },
  // museum: museum: a gallery wall at night, plum black, warm spot, brass labels, a cream ink print in a lit frame (Cinetic Short)
  museum: {
    ink: '#17121C', ink2: '#241C2C', graphite: '#4A3F57', ash: '#9F93AD', bone: '#F2ECDF',
    signal: '#FF5A47', ember: '#FFB38A', blood: '#8E1B2C', acid: '#E8C15A', halation: [1.0, 0.6, 0.35],
  },
  // hearth: a walnut shelf in a living room at night: warm paper type on dark wood, amber hearth light for the free screen, a cold cloud blue for the ad screen
  hearth: {
    ink: '#0E0B09', ink2: '#1B1511', graphite: '#5C4A3C', ash: '#A99787', bone: '#F4EBDD',
    signal: '#FF9A3C', ember: '#FFCF8F', blood: '#B9481F', acid: '#63B8FF', halation: [1.0, 0.55, 0.22],
  },
  // wheatpaste: a street wall of pasted ad posters torn away strip by strip: black paste, paper white, poster orange-red and caution yellow
  wheatpaste: {
    ink: '#121110', ink2: '#1F1C19', graphite: '#57514A', ash: '#A09A90', bone: '#F3EEE2',
    signal: '#FF4B1F', ember: '#FFB28C', blood: '#B12A0C', acid: '#FFD21A', halation: [1.0, 0.45, 0.16],
  },
  // nightshift: a dark night office with a wall of eight lit monitors: deep night navy, cool white type, coral agent cursor, mint for verified
  nightshift: {
    ink: '#090B14', ink2: '#121628', graphite: '#3B425C', ash: '#98A0BA', bone: '#EDF0F7',
    signal: '#FF6F61', ember: '#FFB3A8', blood: '#A3333F', acid: '#6EF0C8', halation: [1.0, 0.42, 0.34],
  },
  // replay: a sports video-referee replay: broadcast navy, ruling yellow, a red card stamp and cyan offside check lines
  replay: {
    ink: '#07101F', ink2: '#0F1B33', graphite: '#31466B', ash: '#8FA3C4', bone: '#F4F6FA',
    signal: '#FFE14D', ember: '#FFF2A6', blood: '#E3342F', acid: '#27D3F5', halation: [1.0, 0.8, 0.25],
  },
  // daylight: a sunlit desk: warm paper white, cobalt accent, tangerine and mint, a glossy black phone and a silver monitor
  daylight: {
    ink: '#10131A', ink2: '#232936', graphite: '#3A4150', ash: '#8A93A3', bone: '#F3F1EC',
    signal: '#1F6BFF', ember: '#FF7A1A', blood: '#E5372F', acid: '#12B886', halation: [1.0, 0.85, 0.7],
  },
  // sticker: glossy die-cut vinyl stickers slapped on flat colour floods: hot pink, orange, lime, deep plum
  sticker: {
    ink: '#141019', ink2: '#2A2233', graphite: '#4A4257', ash: '#A79FB3', bone: '#FFF8F0',
    signal: '#FF3D81', ember: '#FF9F1C', blood: '#E4002B', acid: '#B7F500', halation: [1.0, 0.7, 0.8],
  },
  // workbench: a night workbench: deep ink navy with a drifting dot grid, warm bone type, amber hex-nut helper and marker captions, mint for what arrives
  workbench: {
    ink: '#0D1122', ink2: '#181E36', graphite: '#3B4468', ash: '#8C94B4', bone: '#F5F2EA',
    signal: '#FFB020', ember: '#FFD98A', blood: '#E8590C', acid: '#36E2A6', halation: [1.0, 0.62, 0.2],
  },
  // pitwall: pitwall: a motorsport timing wall for Blood: carbon black, sector purple for the fast lap, race red, amber flag, bone timing type
  pitwall: {
    ink: '#0B0D11', ink2: '#151922', graphite: '#2B313E', ash: '#8C95A8', bone: '#F2F4F8',
    signal: '#FF3B2F', ember: '#FFB327', blood: '#C8102E', acid: '#B46CFF', halation: [1.0, 0.45, 0.35],
  },
  // scoreboard: scoreboard: a stadium LED board at night for the Blood Short: amber dot matrix, green lamps, red warning, deep blue-black sky
  scoreboard: {
    ink: '#05070C', ink2: '#0C111B', graphite: '#1D2533', ash: '#77839A', bone: '#F4F2EA',
    signal: '#FFC21A', ember: '#FF7A14', blood: '#FF3B3B', acid: '#3CF29A', halation: [1.0, 0.72, 0.2],
  },
  // keepsake: keepsake: a holiday-night photo archive: deep indigo-black, warm photo-paper white, periwinkle search blue, amber fairy-light warmth (the Immich video)
  keepsake: {
    ink: '#0C0A14', ink2: '#17142A', graphite: '#3A3658', ash: '#9D99BB', bone: '#F7F2E8',
    signal: '#7C9BFF', ember: '#FFB85C', blood: '#FF5D6C', acid: '#5EE6A8', halation: [1.0, 0.72, 0.42],
  },
  // frost: frost: deep pine winter green with coral, gold and mint, for the kinetic Immich Short
  frost: {
    ink: '#0B1F1C', ink2: '#12332D', graphite: '#2F5A4F', ash: '#9DBFB3', bone: '#F5FAF6',
    signal: '#FF7A5C', ember: '#FFCB47', blood: '#E63946', acid: '#7BF1C4', halation: [1.0, 0.75, 0.35],
  },
  // blacklight: a printed front page on a dark desk under a UV torch: violet-black, warm paper, UV violet, glowing invisible ink, HN-style orange (the Hacker News video)
  blacklight: {
    ink: '#0C0818', ink2: '#171030', graphite: '#2C2248', ash: '#8F86AC', bone: '#F3EFE2',
    signal: '#9B6BFF', ember: '#FF6600', blood: '#E5484D', acid: '#8DFFB5', halation: [0.55, 0.38, 1.0],
  },
  // switchboard: a steel switch panel under a live page: gunmetal, warm cream, orange and amber lamps, Christmas red and green (the Hacker News Short)
  switchboard: {
    ink: '#101417', ink2: '#1C2429', graphite: '#36434B', ash: '#97A6AD', bone: '#F4EFE3',
    signal: '#FF7A1A', ember: '#FFC24A', blood: '#CC1010', acid: '#3FCB6B', halation: [1.0, 0.62, 0.3],
  },
  // snowglobe: WLED video: a miniature winter house at night, warm LED gold on deep navy
  snowglobe: {
    ink: '#070B18', ink2: '#10172E', graphite: '#222C4A', ash: '#8792B2', bone: '#F3EEE4',
    signal: '#FFC247', ember: '#FF7A45', blood: '#E8405A', acid: '#5FE39A', halation: [1.0, 0.63, 0.35],
  },
  // marquee: WLED Short (kinetic): theatre-bulb marquee, deep plum, bulb yellow, teal
  marquee: {
    ink: '#1A0E22', ink2: '#2A1636', graphite: '#43264F', ash: '#A891B4', bone: '#FFF3DC',
    signal: '#FFC93C', ember: '#FF6F3D', blood: '#E03E52', acid: '#4FD6C4', halation: [1.0, 0.7, 0.31],
  },
  // pneumatic: a pneumatic-tube post office: walnut wall, brass tubes, paper capsules, vermilion stamp, approval green (DSH Go video)
  pneumatic: {
    ink: '#140D08', ink2: '#23170F', graphite: '#4B3421', ash: '#B59F86', bone: '#F5ECDC',
    signal: '#E9AE52', ember: '#EC5B30', blood: '#C0392B', acid: '#8BD173', halation: [1.0, 0.7, 0.35],
  },
  // tubestation: a teal-enamel tube station: cream slips, lamp amber, coral stamps (DSH Go Short)
  tubestation: {
    ink: '#061A1D', ink2: '#0C2A2E', graphite: '#1A4B4F', ash: '#92B5AF', bone: '#F7F0E1',
    signal: '#FFC455', ember: '#FF6D4D', blood: '#D94452', acid: '#75E39E', halation: [0.55, 1.0, 0.85],
  },
  // primetime: night living room; TV glow; sponsored yellow vs calm glass blue (Free My TV video)
  primetime: {
    ink: '#0B0E1A', ink2: '#151B2E', graphite: '#2A3348', ash: '#8A93A8', bone: '#EEF3FA',
    signal: '#6FD3FF', ember: '#FFB35C', blood: '#FF6A55', acid: '#FFD23F', halation: [1.0, 0.66, 0.36],
  },
  // clicker: a giant TV remote on cream; Home button orange (Free My TV Short)
  clicker: {
    ink: '#141416', ink2: '#222226', graphite: '#3A3A42', ash: '#9A9AA6', bone: '#F3EFE6',
    signal: '#FF6A3D', ember: '#FFB000', blood: '#FF6A55', acid: '#B8F24A', halation: [1.0, 0.47, 0.24],
  },
  // atelier: a sculptor's studio: a porcelain GNM head on saturated seamless backdrops, tangerine faders (GNM Head Short)
  atelier: {
    ink: '#14161F', ink2: '#20232F', graphite: '#3B4054', ash: '#A7ACBF', bone: '#F5F0E6',
    signal: '#FF6B35', ember: '#FFB13B', blood: '#C73A24', acid: '#35E0AE', halation: [1.0, 0.55, 0.3],
  },
  // airmail: airmail: cream writing paper, navy ink, airmail red and blue envelope stripes, teal delivery stamps; postcards and a folded paper plane (LocalSend)
  airmail: {
    ink: '#14213D', ink2: '#233456', graphite: '#5C677D', ash: '#8D97A8', bone: '#F4ECDC',
    signal: '#D7263D', ember: '#F29E4C', blood: '#9E1B32', acid: '#0F8B8D', halation: [1.0, 0.7, 0.4],
  },
  // lockbox: password alarm: bright paper-yellow, coral alarm, mint all-clear (Have I Been Pwned Short, 30 Dec)
  lockbox: {
    ink: '#0E1A2B', ink2: '#16263D', graphite: '#4E5F78', ash: '#93A3B8', bone: '#FFF6E3',
    signal: '#FFCB2E', ember: '#FF6B57', blood: '#C8102E', acid: '#35D08F', halation: [1.0, 0.8, 0.18],
  },
  // keycap: keycap: night desk, keycap cream and unlocked-letter lime (keybr typing Short, 31 Dec)
  keycap: {
    ink: '#1D1433', ink2: '#2C2148', graphite: '#5B4E7C', ash: '#A79FC2', bone: '#F7F1E3',
    signal: '#C6F45A', ember: '#FF6FA8', blood: '#D2264F', acid: '#5ED3F3', halation: [0.72, 0.95, 0.35],
  },
  // goldleaf: City Roads Short: gilded map print on a midnight gallery wall
  goldleaf: {
    ink: '#0B1230', ink2: '#141C42', graphite: '#2A3358', ash: '#8C93B8', bone: '#F4EBD6',
    signal: '#F2C14E', ember: '#E4572E', blood: '#B0313B', acid: '#7FE3C4', halation: [0.95, 0.76, 0.31],
  },
  // volt: workout.cool Short (2 Jan 2027): athletic volt on charcoal; the app's blue for lit muscles
  volt: {
    ink: '#101214', ink2: '#1B1F24', graphite: '#3A414B', ash: '#9AA3AE', bone: '#F4F5EF',
    signal: '#CCFF33', ember: '#FF6A3D', blood: '#D7263D', acid: '#2F6BFF', halation: [0.8, 1.0, 0.2],
  },
  // oxblood: Blood long video (2 Jan 2027): near-black oxblood room, warm bone type, signal red and amber for wins and warnings
  oxblood: {
    ink: '#0F0C0D', ink2: '#1C1517', graphite: '#4A3A3D', ash: '#A89C9D', bone: '#F5EEE6',
    signal: '#FF4D4A', ember: '#FF9A3D', blood: '#B3122E', acid: '#FFD146', halation: [1.0, 0.28, 0.22],
  },
} as const;

export type ThemeName = keyof typeof THEMES;
export const THEME_NAME: ThemeName = (EPISODE.theme in THEMES ? EPISODE.theme : 'signal') as ThemeName;
const T = THEMES[THEME_NAME];
export const HALATION: [number, number, number] = [...T.halation] as [number, number, number];

export const HEX = {
  ink: T.ink, // background
  ink2: T.ink2, // raised background (panels, paper-in-the-dark)
  graphite: T.graphite, // dim lines, secondary text
  ash: T.ash, // mid grey
  bone: T.bone, // paper / primary text
  signal: T.signal, // the spark, the fuse, the accent
  ember: T.ember, // hotter, lighter signal for cores/highlights
  blood: T.blood, // deep signal for shadows
  acid: T.acid, // the one rare accent
};

export type PaletteKey = keyof typeof HEX;

/** Linear RGB triplets for GL uniforms. */
export const LIN: Record<PaletteKey, [number, number, number]> = Object.fromEntries(
  Object.entries(HEX).map(([k, v]) => [k, hexToLinear(v)]),
) as Record<PaletteKey, [number, number, number]>;

/** CSS rgba() for Canvas2D. */
export function rgba(key: PaletteKey | string, a = 1): string {
  const hex = (HEX as Record<string, string>)[key] ?? key;
  const n = parseInt(hex.replace('#', ''), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}
