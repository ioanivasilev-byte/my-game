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
    look: { camo: ['#3e4650', '#262b31', '#59626c', '#1a1e22'], person: 0, scheme: 'wraith', gear: ['helmet1', 'nvg', 'headset', 'gaiter', 'admin', 'radio', 'holster', 'knees'], armband: 0x2e7cff },
  },
  {
    id: 'nomad', name: 'NOMAD', role: 'Marksman', origin: 'Plovdiv',
    bio: 'Patient and methodical. Spent six winters watching the ring road from abandoned towers. Never misses twice.',
    look: { camo: ['#5d5a4a', '#3a382c', '#7b7660', '#2a281e'], person: 1, scheme: 'nomad', gear: ['helmet2', 'goggles', 'scarf', 'strap', 'pack', 'dump', 'holster'], armband: 0x2e7cff },
  },
  {
    id: 'viper', name: 'VIPER', role: 'Breacher', origin: 'Varna',
    bio: 'Demolitions and shotguns. If there is a wall in the way, there will not be for long.',
    look: { camo: ['#3b4a3c', '#25302a', '#566b55', '#1a221c'], person: 2, scheme: 'viper', gear: ['helmet1', 'balaclava', 'glasses', 'admin', 'dump', 'pack', 'knees'], armband: 0x2e7cff },
  },
  {
    id: 'atlas', name: 'ATLAS', role: 'Support / Rifleman', origin: 'Burgas',
    bio: 'Veteran rifleman and squad anchor. Holds the line while the team moves. Calm voice on the radio when it matters.',
    look: { camo: ['#4f5257', '#36383c', '#6e7177', '#222428'], person: 4, scheme: 'atlas', gear: ['helmet1', 'headset', 'strap', 'glasses', 'admin', 'radio', 'pack', 'holster', 'knees'], armband: 0x2e7cff },
  },
];

export function operatorById(id: string) {
  return OPERATORS.find((o) => o.id === id) ?? OPERATORS[0];
}
