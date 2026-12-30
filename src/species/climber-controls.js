// The dials of a plant that climbs or creeps (core/climber.js), over species.params.climb and species.foliage.
import { varietyControls } from './shrub-controls.js';

const climb = (s) => s.params.climb;
const dial = (key, name, min, max, step, get, set) => ({ key, name, min, max, step, get, set });

/**
 * @param {object} r  ranges by key; `ground`: what else changes when it creeps, (s) => void; `shoots`: false for a species without side shoots
 */
export function climberControls(r = {}) {
  const range = (key, min, max) => r[key] ?? [min, max];
  return [
    { key: 'climbs', name: 'Climbs', dropdown: { 'A trunk': 'trunk', 'A wall': 'wall', 'Over the ground': 'ground' }, get: (s) => climb(s).on,
      set: (s, v) => { if (v === climb(s).on) return; climb(s).on = v; if (v === 'ground') { Object.assign(climb(s), r.onTheGround?.climb); if (s.foliage) Object.assign(s.foliage, r.onTheGround?.foliage); } } },
    dial('high', 'How high, or how far (m)', ...range('high', 0.4, 8), 0.1, (s) => climb(s).height, (s, v) => { climb(s).height = v; }),
    dial('trunkRadius', 'Radius of the trunk (m)', ...range('trunkRadius', 0.05, 0.6), 0.01, (s) => climb(s).radius, (s, v) => { climb(s).radius = v; }),
    { key: 'host', name: 'The trunk (or trellis)', dropdown: { Shown: 1, 'Left out (set it on one of your own)': 0 }, get: (s) => (climb(s).host === false ? 0 : 1), set: (s, v) => { climb(s).host = Number(v) === 1; } },
    dial('starts', 'Stems at the foot', ...range('starts', 1, 16), 1, (s) => climb(s).starts, (s, v) => { climb(s).starts = Math.round(v); }),
    dial('fork', 'Forks a metre', ...range('fork', 0, 2), 0.05, (s) => climb(s).fork, (s, v) => { climb(s).fork = v; }),
    dial('apart', 'Room between the stems (m)', ...range('apart', 0.06, 0.5), 0.01, (s) => climb(s).apart, (s, v) => { climb(s).apart = v; }),
    dial('thick', 'Thickness of the stems (mm)', ...range('thick', 2, 60), 1, (s) => climb(s).thick * 2000, (s, v) => { climb(s).thick = v / 2000; }),
    dial('bareBelow', 'Bare below', ...range('bareBelow', 0, 1), 0.05, (s) => climb(s).bare ?? 0, (s, v) => { climb(s).bare = v; }),
    dial('leafEvery', 'A leaf every (cm)', ...range('leafEvery', 3, 30), 0.5, (s) => climb(s).leaf.every * 100, (s, v) => { climb(s).leaf = { ...climb(s).leaf, every: v / 100 }; }),
    dial('leafletSize', 'Length of a leaflet (m)', ...range('leafletSize', 0.03, 0.2), 0.005, (s) => s.foliage.clusterSize, (s, v) => { s.foliage.clusterSize = v; }),
    ...(r.shoots === false ? [] : [
      dial('shootsApart', 'A side shoot every (m)', ...range('shootsApart', 0.1, 3), 0.05, (s) => climb(s).shoots?.every ?? 3, (s, v) => { climb(s).shoots = { ...climb(s).shoots, every: v }; }),
      dial('shootLength', 'Length of the side shoots (m)', ...range('shootLength', 0.1, 1.2), 0.05, (s) => climb(s).shoots?.long ?? 0.4, (s, v) => { climb(s).shoots = { ...climb(s).shoots, long: v }; }),
    ]),
  ];
}

export const climberAdvancedControls = () => [
  ...varietyControls().filter((c) => c.key === 'unlike'),
  dial('wander', 'How much the stems wander (°)', 0, 70, 1, (s) => climb(s).wander, (s, v) => { climb(s).wander = v; }),
  dial('stalkLength', 'Length of the leaf stalks (m)', 0.02, 0.3, 0.01, (s) => climb(s).leaf.stalk, (s, v) => { climb(s).leaf = { ...climb(s).leaf, stalk: v }; }),
];
