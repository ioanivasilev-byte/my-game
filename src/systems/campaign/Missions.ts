import type { MapId } from '../../world/Maps';
import type { WeatherId } from '../../world/Weather';

export type P3 = [number, number, number];

/** An enemy: where, with what, and whether he keeps to his post until something alerts him. */
export interface Guard {
  at: P3;
  gun?: string;
  /** Point he watches while on post. */
  faces?: P3;
  boss?: string;
}

export interface MissionStep {
  title: string;
  /** What to do, shown for a few seconds. */
  text: string;
  kind: 'go' | 'clear' | 'use' | 'defend';
  /** Places for `go` (first one) and `use` (all of them, in any order). */
  at?: P3[];
  /** Distance that counts as being there. */
  near?: number;
  /** `use`: what the button says and how long to hold it. */
  label?: string;
  hold?: number;
  /** `defend`: how long; any other step: time limit. */
  seconds?: number;
  guards?: Guard[];
  /** `defend`: where reinforcements come from, and how many at a time. */
  from?: P3[];
  atOnce?: number;
  /** Radio message when the step is done. */
  radio?: string;
  /** What happens in the world: when the step starts or when it is done. */
  onStart?: 'collapse';
  onDone?: 'free' | 'sink';
}

export interface Mission {
  id: string;
  n: number;
  name: string;
  map: MapId;
  weather: WeatherId;
  time: string;
  brief: string;
  goals: string[];
  start: P3;
  yaw: number;
  /** Friendly soldiers from the start. */
  allies: number;
  /** A captive waits here until a step frees him. */
  captive?: P3;
  /** Who the captive is (ORION if not said). */
  hero?: string;
  steps: MissionStep[];
  end: string;
}

const DECK = 4.2;

export const MISSIONS: Mission[] = [
  {
    id: 'm1', n: 1, name: 'LANTERN', map: 'city', weather: 'rain', time: '05:40 · ABANDONED CITY',
    brief: 'ORION went silent two hours ago. He is held on the upper floor of the apartment block north of the boulevard. Go in quietly: a guard who has not heard you can be taken with the knife, best from behind or crouched.',
    goals: ['Find the block', 'Free ORION', 'Hold the pickup point'],
    start: [-60, 0, -46], yaw: -Math.PI / 2, allies: 0, captive: [29.5, 3.35, -39],
    steps: [
      { title: 'REACH THE YARD', text: 'Cross the back yards to the east. Two guards are out there. Stay low.', kind: 'go', at: [[0, 0, -38]], near: 7, guards: [{ at: [-30, 0, -52], faces: [0, 0, -52], gun: 'smg' }, { at: [-12, 0, -40], faces: [30, 0, -40], gun: 'ak' }] },
      { title: 'ENTER THE BLOCK', text: 'ORION is upstairs. Get into the ground floor.', kind: 'go', at: [[26.5, 0.15, -37.5]], near: 4, guards: [{ at: [24, 0, -7], faces: [24, 0, 20], gun: 'ak' }, { at: [28, 0.15, -39], faces: [25, 0.15, -30], gun: 'shotgun' }, { at: [29.5, 0.15, -27], faces: [24, 0.15, -14], gun: 'smg' }] },
      { title: 'CLEAR THE BLOCK', text: 'Take out everyone inside before you touch the ropes.', kind: 'clear', guards: [{ at: [22, 3.35, -27], faces: [22, 3.35, -36], gun: 'smg' }, { at: [25, 3.35, -37.5], faces: [22, 3.35, -30], gun: 'ak' }], radio: 'BLOCK CLEAR · FIND ORION' },
      { title: 'FREE ORION', text: 'Go to ORION on the upper floor and hold USE to cut the ropes.', kind: 'use', at: [[29.5, 3.35, -39]], label: 'CUT THE ROPES', hold: 2.5, onDone: 'free', radio: 'ORION: "GOOD TO SEE YOU. LET\'S GO."' },
      { title: 'GET TO THE PICKUP', text: 'ORION covers you. Cross the boulevard to the square in the south.', kind: 'go', at: [[18, 0, 37]], near: 6, guards: [{ at: [46, 0, 0], gun: 'ak' }, { at: [0, 0, 3], gun: 'smg' }, { at: [30, 0, 44], gun: 'ak' }] },
      { title: 'HOLD THE PICKUP', text: 'Stay alive until the helicopter is here. You may leave the marker: get behind a wall or a car.', kind: 'defend', seconds: 45, at: [[18, 0, 37]], from: [[62, 0, 52], [46, 0, 0], [-16, 0, 40], [-12, 0, -2]], atOnce: 3 },
    ],
    end: 'ORION is home. He says the shipment is coming in through the metro.',
  },
  {
    id: 'm2', n: 2, name: 'LAST TRAIN', map: 'metro', weather: 'storm', time: '22:15 · METRO',
    brief: 'The enemy uses the old station as a depot. Restart the power, hold the hall while the archive uploads, then leave through the east tunnel. The roof will not take much more: when it starts to go, run.',
    goals: ['Clear the platform', 'Restore the power', 'Escape through the tunnel'],
    start: [-48, 6, 38], yaw: -Math.PI / 2, allies: 1,
    steps: [
      { title: 'GET INTO THE STATION', text: 'ORION is with you. Go down to the platform.', kind: 'go', at: [[-20, 0, 10.5]], near: 6, guards: [{ at: [-30, 6, 0], faces: [-40, 6, 25], gun: 'ak' }, { at: [0, 6, 25], faces: [-40, 6, 25], gun: 'dmr' }] },
      { title: 'CLEAR THE PLATFORM', text: 'Every soldier on the platforms and in the train.', kind: 'clear', guards: [{ at: [8, 0, 10.5], faces: [-20, 0, 10.5], gun: 'ak' }, { at: [-4, 0, 10.5], faces: [-20, 0, 10.5], gun: 'smg' }, { at: [24, 0, 10.5], faces: [0, 0, 10.5], gun: 'ak' }, { at: [-14, 0, -10.5], faces: [8, 0, -10.5], gun: 'shotgun' }], radio: 'PLATFORM CLEAR' },
      { title: 'RESTORE THE POWER', text: 'The switchboard is on the footbridge above the tracks. Hold USE.', kind: 'use', at: [[0, 3.1, 0]], label: 'START THE POWER', hold: 4, radio: 'POWER IS ON · UPLOAD RUNNING' },
      { title: 'HOLD THE HALL', text: 'They know you are here. Hold out until the upload is done.', kind: 'defend', seconds: 50, at: [[0, 3.1, 0]], from: [[30, 0, 10.5], [-34, 0, 10.5], [30, 0, -10.5], [-30, 0, -10.5], [0, 6, 25]], atOnce: 3, radio: 'UPLOAD DONE · THE ROOF IS GOING' },
      { title: 'RUN', text: 'Down onto the tracks and east through the tunnel, now!', kind: 'go', at: [[54, -1.3, 0]], near: 5, seconds: 75, onStart: 'collapse' },
    ],
    end: 'The archive names a ship. It leaves the harbour tonight.',
  },
  {
    id: 'm3', n: 3, name: 'DEAD WEIGHT', map: 'port', weather: 'night', time: '01:30 · PORT',
    brief: 'The freighter carries the weapons. Put a charge in the hold, one in the bridge tower and one on the foredeck, and get off before they go. It is dark: use the night vision.',
    goals: ['Reach the quay', 'Plant three charges', 'Get clear of the ship'],
    start: [-62, 0.02, 28], yaw: 0, allies: 0,
    steps: [
      { title: 'REACH THE QUAY', text: 'Between the containers to the ship. Night vision and the knife are your friends.', kind: 'go', at: [[-20, 0.02, -26]], near: 6, guards: [{ at: [-40, 0.02, -8], faces: [-40, 0.02, -26], gun: 'ak' }, { at: [-20, 0.02, -8], faces: [10, 0.02, -8], gun: 'smg' }, { at: [-50, 0.02, -26], faces: [-20, 0.02, -26], gun: 'ak' }] },
      { title: 'PLANT THE CHARGES', text: 'Hold, bridge tower and foredeck, in any order. Hold USE at each marker.', kind: 'use', at: [[-18, 0.2, -43.5], [-46, DECK, -40.5], [4, DECK, -38]], label: 'PLANT THE CHARGE', hold: 3, guards: [{ at: [-24, DECK, -36], faces: [-40, DECK, -36], gun: 'ak' }, { at: [-12, DECK, -45], faces: [4, DECK, -40], gun: 'smg' }, { at: [-16.5, 0.2, -43], faces: [-18, 1.5, -38], gun: 'shotgun' }, { at: [-40, DECK, -40.5], faces: [-24, DECK, -38], gun: 'ak' }], radio: 'ALL CHARGES SET · GET OFF THE SHIP' },
      { title: 'GET CLEAR', text: 'Off the ship and across the yard before it goes up.', kind: 'go', at: [[20, 0.02, 8]], near: 6, seconds: 80, guards: [{ at: [10, 0.02, -26], gun: 'ak' }, { at: [0, 0.02, -8], gun: 'smg' }, { at: [40, 0.02, -2], gun: 'ak' }], onDone: 'sink' },
    ],
    end: 'The ship is gone. The last orders came from a radio station in the mountains.',
  },
  {
    id: 'm4', n: 4, name: 'WHITEOUT', map: 'winter', weather: 'fog', time: '06:20 · WINTER BASE',
    brief: 'Copy the files from the command bunker, then silence the transmitter on the radar hill. The fog hides you as well as them.',
    goals: ['Copy the files', 'Destroy the transmitter', 'Hold until the pickup'],
    start: [-58, 0.02, -36], yaw: -Math.PI / 2, allies: 1,
    steps: [
      { title: 'PAST THE BARRACKS', text: 'Go past the barracks to the parade ground.', kind: 'go', at: [[-20, 0.02, 0]], near: 6, guards: [{ at: [-44, 0.3, -23], faces: [-34, 0.3, -23], gun: 'smg' }, { at: [-34, 0.02, 0], faces: [-34, 0.02, 20], gun: 'ak' }] },
      { title: 'COPY THE FILES', text: 'Into the bunker. Hold USE at the terminal.', kind: 'use', at: [[0, 0.1, 0]], label: 'COPY THE FILES', hold: 5, guards: [{ at: [-5, 0.1, -5], faces: [5, 0.1, -5], gun: 'shotgun' }, { at: [5, 0.1, 5], faces: [-5, 0.1, 5], gun: 'smg' }, { at: [0, 4.3, -4], faces: [20, 4.3, -4], gun: 'dmr' }], radio: 'FILES COPIED · NOW THE TRANSMITTER' },
      { title: 'SILENCE THE RADAR', text: 'Up the hill in the south to the dome. Hold USE at the transmitter.', kind: 'use', at: [[0, 4.55, 40]], label: 'SET THE CHARGE', hold: 4, guards: [{ at: [9, 4.55, 35], faces: [0, 4.55, 24], gun: 'ak' }, { at: [-14, 4.55, 34], faces: [-14, 4.55, 20], gun: 'dmr' }, { at: [14, 4.55, 46], faces: [0, 4.55, 40], gun: 'ak' }], radio: 'TRANSMITTER DOWN · THEY ARE COMING UP THE HILL' },
      { title: 'HOLD THE HILL', text: 'You have the high ground. Hold it until the helicopter arrives.', kind: 'defend', seconds: 60, at: [[0, 4.55, 40]], from: [[46, 0.02, 6], [20, 0.02, 0], [-24, 0.02, 30], [-20, 0.02, 0], [24, 0.02, -10]], atOnce: 4 },
    ],
    end: 'The files give a name, KOBRA, and a flight: the old airport, before dawn.',
  },
  {
    id: 'm5', n: 5, name: 'BLACKOUT', map: 'airport', weather: 'storm', time: '04:55 · OLD AIRPORT',
    brief: 'KOBRA is about to fly out. Search the airliner, find him in the hangar and end it. He wears heavy armour and carries a machine gun: go for the head and use grenades.',
    goals: ['Search the airliner', 'Eliminate KOBRA', 'Call it in from the tower'],
    start: [-61.5, 0.19, 10], yaw: -Math.PI / 2, allies: 2,
    steps: [
      { title: 'THROUGH THE TERMINAL', text: 'Clear the hall with ORION and HAWK and go out onto the apron.', kind: 'go', at: [[-20, 0.03, 4]], near: 6, guards: [{ at: [-46, 0.19, 8], faces: [-58, 0.19, 10], gun: 'ak' }, { at: [-44, 0.19, 17], faces: [-56, 0.19, 14], gun: 'smg' }, { at: [-46, 4.5, 16], faces: [-56, 4.5, 12], gun: 'dmr' }] },
      { title: 'SEARCH THE AIRLINER', text: 'Take the stairs into the cabin. Hold USE at the flight bag in the back row.', kind: 'use', at: [[6, 2.2, -14.5]], near: 2.4, label: 'SEARCH THE BAG', hold: 3, guards: [{ at: [-8, 2.2, -14.5], faces: [6, 2.2, -14.5], gun: 'shotgun' }, { at: [0, 0.03, 4], faces: [-20, 0.03, 4], gun: 'ak' }, { at: [12, 0.03, 10], faces: [0, 0.03, 4], gun: 'ak' }], radio: 'HE IS IN THE HANGAR' },
      { title: 'ELIMINATE KOBRA', text: 'East, into the hangar. Aim for the head.', kind: 'clear', guards: [{ at: [56, 0.12, 24], faces: [44, 0.12, 22], gun: 'lmg', boss: 'KOBRA' }, { at: [44, 0.12, 22], faces: [30, 0.12, 14], gun: 'ak' }, { at: [60, 0.12, 9], faces: [40, 0.12, 9], gun: 'carbine' }, { at: [56, 4.2, 33], faces: [44, 4.2, 25], gun: 'dmr' }], radio: 'KOBRA IS DOWN' },
      { title: 'CALL IT IN', text: 'The radio works only in the control tower. Go up to the top.', kind: 'use', at: [[0, 12.15, 39.5]], near: 3, label: 'SEND THE MESSAGE', hold: 3, guards: [{ at: [-6, 0.17, 41], faces: [0, 0.17, 33], gun: 'smg' }, { at: [6, 4.15, 38], faces: [0, 4.15, 43], gun: 'shotgun' }] },
    ],
    end: 'The lights in the city come back on, one block at a time. Then KOBRA\'s phone starts to ring: a number from the south.',
  },
  {
    id: 'm6', n: 6, name: 'SIROCCO', map: 'medina', weather: 'dusk', time: '18:20 · MEDINA',
    brief: 'The number on KOBRA\'s phone belongs to JACKAL, the dealer who paid for everything. His ledger is hidden in one of three houses in the old town. Find it, then find him: he sits in the kasbah with a machine gun.',
    goals: ['Search three houses', 'Eliminate JACKAL', 'Reach the caravanserai in time'],
    start: [-55, 0.05, 2], yaw: -Math.PI / 2, allies: 1,
    steps: [
      { title: 'INTO THE SOUK', text: 'ORION is with you. Go through the gate and along the covered street to the square.', kind: 'go', at: [[-14, 0.05, 0]], near: 6, guards: [{ at: [-34, 0.05, 0], faces: [-46, 0.05, 0], gun: 'ak' }, { at: [-22, 0.05, 0], faces: [-40, 0.05, 0], gun: 'smg' }] },
      { title: 'FIND THE LEDGER', text: 'The riad, the tanners\' house and the tea house, in any order. All three are upstairs. Hold USE at each marker.', kind: 'use', at: [[-26, 3.55, -17.4], [-24, 3.6, 36.4], [6, 3.5, -23.6]], near: 2.6, label: 'SEARCH THE ROOM', hold: 3, guards: [{ at: [-30.5, 0.12, -23], faces: [-26, 0.12, -14], gun: 'shotgun' }, { at: [-29, 0.05, 24], faces: [-22, 0.05, 10], gun: 'ak' }, { at: [-24, 3.6, 33], faces: [-30, 3.6, 24], gun: 'smg' }, { at: [6, 0.12, -23.6], faces: [0, 0.05, -10], gun: 'ak' }], radio: 'GOT THE LEDGER · JACKAL IS IN THE KASBAH' },
      { title: 'ELIMINATE JACKAL', text: 'East to the kasbah. The ramparts give you height. Aim for the head.', kind: 'clear', guards: [{ at: [34, 0.05, -26], faces: [18, 0.05, -28], gun: 'lmg', boss: 'JACKAL' }, { at: [24, 4.1, -40], faces: [30, 0.05, -28], gun: 'dmr' }, { at: [18, 0.05, -28], faces: [4, 0.05, -30], gun: 'ak' }, { at: [34, 0.05, -10], faces: [20, 0.05, 0], gun: 'smg' }], radio: 'JACKAL IS DOWN · THE WHOLE TOWN IS AWAKE' },
      { title: 'RUN FOR THE TRUCK', text: 'It waits in the yard of the caravanserai in the south. It will not wait for long.', kind: 'go', at: [[33.5, 0.12, 28]], near: 5, seconds: 95, guards: [{ at: [34, 0.05, 0], gun: 'ak' }, { at: [17, 0.05, 2], gun: 'smg' }, { at: [16, 0.05, 30], gun: 'ak' }] },
    ],
    end: 'The ledger names a cable-car station high in the mountains. HAWK went ahead to look, and has stopped answering.',
  },
  {
    id: 'm7', n: 7, name: 'THIN AIR', map: 'pass', weather: 'fog', time: '05:10 · MOUNTAIN PASS',
    brief: 'HAWK is held upstairs in the mountain hut. Cross the gorge, take the sawmill so nobody is behind you, get HAWK out and leave with the cable car. The motor is slow: you will have to hold the station.',
    goals: ['Cross the gorge', 'Free HAWK', 'Start the cable car'],
    start: [-57, 2.2, 3], yaw: -Math.PI / 2, allies: 1, captive: [29, 10, -25], hero: 'HAWK',
    steps: [
      { title: 'CROSS THE GORGE', text: 'Over the bridge with ORION. The fog hides you until you shoot.', kind: 'go', at: [[14, 3.9, 6.6]], near: 6, guards: [{ at: [-26, 4, 4], faces: [-46, 4, 2], gun: 'ak' }, { at: [-14, 3.95, 9.6], faces: [-26, 4, 4], gun: 'smg' }] },
      { title: 'TAKE THE SAWMILL', text: 'Everyone in the sawmill, down the slope in the south.', kind: 'clear', guards: [{ at: [28, 2.88, 28], faces: [22, 2.88, 18], gun: 'ak' }, { at: [31, 2.88, 23], faces: [20, 2.88, 14], gun: 'shotgun' }, { at: [37, 3, 17], faces: [24, 3, 10], gun: 'smg' }], radio: 'SAWMILL CLEAR · NOW THE HUT' },
      { title: 'FREE HAWK', text: 'HAWK is on the upper floor of the hut in the north. Hold USE to cut the ropes.', kind: 'use', at: [[29, 10, -25]], label: 'CUT THE ROPES', hold: 2.5, guards: [{ at: [32, 7.06, -16], faces: [32, 4, 0], gun: 'dmr' }, { at: [30, 7.06, -21.6], faces: [32.5, 7.06, -16], gun: 'shotgun' }, { at: [44, 7, -20], faces: [40, 5, -4], gun: 'ak' }], onDone: 'free', radio: 'HAWK: "TOOK YOU LONG ENOUGH."' },
      { title: 'START THE CABLE CAR', text: 'Up the hill to the station. Hold USE at the motor.', kind: 'use', at: [[51, 9.06, -36]], near: 3, label: 'START THE MOTOR', hold: 4, guards: [{ at: [51, 9.06, -36.6], faces: [48, 9.06, -32], gun: 'smg' }, { at: [46, 8, -29], faces: [42, 7, -20], gun: 'ak' }], radio: 'MOTOR RUNNING · THE CAR IS ON ITS WAY' },
      { title: 'HOLD THE STATION', text: 'Stay alive until the car is in. The concrete walls are your cover.', kind: 'defend', seconds: 55, at: [[51, 9.06, -36]], from: [[18, 5.8, -23], [37, 3, 17], [45, 4, 6], [21, 6, -36], [30, 4, 2]], atOnce: 3 },
    ],
    end: 'From the car you can see the whole valley, and the castle where the last of them are gathering.',
  },
  {
    id: 'm8', n: 8, name: 'DAYBREAK', map: 'valley', weather: 'dusk', time: '06:30 · RIVER VALLEY',
    brief: 'Everyone who is left has come to the valley, and MARSHAL gives the orders. Take the farm, cut both of their radios, then storm the castle on the hill and hold it. ORION and HAWK are with you to the end.',
    goals: ['Take the farm', 'Cut two radios', 'Storm the castle and hold it'],
    start: [-58, 2.5, -34], yaw: -Math.PI / 2, allies: 2,
    steps: [
      { title: 'TAKE THE FARM', text: 'The farmhouse, the yard and the barn. Mind the hens: they give you away.', kind: 'clear', guards: [{ at: [-42, 2.08, -33], faces: [-50, 1.6, -30], gun: 'smg' }, { at: [-31, 2.02, -28], faces: [-46, 1.6, -26], gun: 'ak' }, { at: [-27, 4.62, -31.6], faces: [-31, 2, -24], gun: 'dmr' }], radio: 'THE FARM IS OURS' },
      { title: 'CUT THE RADIOS', text: 'One is in the water mill, one upstairs in the tavern of the village. Hold USE at each marker.', kind: 'use', at: [[20, 4.12, -1.8], [35, 5.52, -27]], near: 2.6, label: 'CUT THE RADIO', hold: 3, guards: [{ at: [4, 1.5, -10.6], faces: [-10, 1.7, -14], gun: 'ak' }, { at: [20, 1.18, -2.2], faces: [20, 2, -12], gun: 'shotgun' }, { at: [29, 2.4, -20], faces: [14, 2, -18], gun: 'smg' }, { at: [35, 2.68, -28], faces: [31, 2.6, -24], gun: 'ak' }], radio: 'BOTH RADIOS ARE DEAD' },
      { title: 'STORM THE CASTLE', text: 'Over the stone bridge and up the hill. MARSHAL wears heavy armour: go for the head and use grenades.', kind: 'clear', guards: [{ at: [-6.4, 6.42, 42], faces: [-6.4, 6.42, 34], gun: 'lmg', boss: 'MARSHAL' }, { at: [4, 2.92, 7], faces: [4, 1.5, -10], gun: 'ak' }, { at: [-9.6, 6.42, 33], faces: [-14, 3, 24], gun: 'dmr' }, { at: [-3, 6.42, 34], faces: [4, 4, 22], gun: 'smg' }], radio: 'MARSHAL IS DOWN · THE REST ARE COMING' },
      { title: 'HOLD THE CASTLE', text: 'The walls are yours now. Hold them until the sun is up.', kind: 'defend', seconds: 60, at: [[-6, 6.42, 35]], from: [[24, 2, 38], [-22, 2.4, 25], [7.4, 0, 14.4], [-40, 1.9, 28.2], [41, 1.9, 29]], atOnce: 4 },
    ],
    end: 'The sun comes over the ridge and nobody shoots back. This time it really is over.',
  },
];
export const missionById = (id: string | null) => MISSIONS.find((m) => m.id === id) ?? null;
