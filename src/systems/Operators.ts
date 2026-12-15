import type { SoldierLook } from '../enemies/SoldierModel';

export interface OperatorDef {
  id: string;
  name: string;
  role: string;
  origin: string;
  bio: string;
  look: SoldierLook;
}

export const OPERATORS: OperatorDef[] = [
  {
    id: 'wraith', name: 'WRAITH', role: 'Assault / Pointman', origin: 'Sofia',
    bio: 'Former urban reconnaissance. First through the door, last to leave. Specialises in close-quarters clearance of multi-storey structures.',
    look: { camo: ['#3e4650', '#262b31', '#59626c', '#1a1e22'], vest: 0x23282d, helmet: 0x2c3238, skin: 0xc49c84, armband: 0x2e7cff, face: 'goggles', seed: 11 },
  },
  {
    id: 'nomad', name: 'NOMAD', role: 'Marksman', origin: 'Plovdiv',
    bio: 'Patient and methodical. Spent six winters watching the ring road from abandoned towers. Never misses twice.',
    look: { camo: ['#5d5a4a', '#3a382c', '#7b7660', '#2a281e'], vest: 0x3d3a2c, helmet: 0x4a4636, skin: 0xa77d62, armband: 0x2e7cff, face: 'mask', seed: 12 },
  },
  {
    id: 'viper', name: 'VIPER', role: 'Breacher', origin: 'Varna',
    bio: 'Demolitions and shotguns. If there is a wall in the way, there will not be for long.',
    look: { camo: ['#3b4a3c', '#25302a', '#566b55', '#1a221c'], vest: 0x2a3329, helmet: 0x34403a, skin: 0xd2aa90, armband: 0x2e7cff, face: 'balaclava', seed: 13 },
  },
  {
    id: 'atlas', name: 'ATLAS', role: 'Support / Rifleman', origin: 'Burgas',
    bio: 'Veteran rifleman and squad anchor. Holds the line while the team moves. Calm voice on the radio when it matters.',
    look: { camo: ['#4f5257', '#36383c', '#6e7177', '#222428'], vest: 0x1e2124, helmet: 0x26292c, skin: 0x8d6650, armband: 0x2e7cff, face: 'goggles', seed: 14 },
  },
];

export function operatorById(id: string) {
  return OPERATORS.find((o) => o.id === id) ?? OPERATORS[0];
}
