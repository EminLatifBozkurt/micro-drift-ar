// Araç sınıfları, pist geometrileri ve oyuncu profili ayarları

export const TOTAL_LAPS = 3;

// accel: gaz ivmesi, topSpeed: düz yol son hızı, turn/driftTurn: rad/sn,
// grip: normal yanal tutuş (60fps başına kalan kayma oranı, düşük = daha yapışkan)
export const CAR_CLASSES = {
  drift: { name: 'CYBER DRIFT',   accel: 15.5, topSpeed: 10.5, nitroSpeed: 15.0, turn: 2.6, driftTurn: 3.8, grip: 0.70, driftGrip: 0.94, jump: 5.6, stunMult: 1.0 },
  buggy: { name: 'MONSTER BUGGY', accel: 14.0, topSpeed: 9.6,  nitroSpeed: 13.6, turn: 2.3, driftTurn: 3.2, grip: 0.66, driftGrip: 0.91, jump: 7.4, stunMult: 0.45 },
  f1:    { name: 'HYPER F1',      accel: 18.5, topSpeed: 12.2, nitroSpeed: 17.5, turn: 2.5, driftTurn: 3.3, grip: 0.62, driftGrip: 0.92, jump: 5.0, stunMult: 1.15 }
};

export const TRACK_DEFS = {
  circuit: [
    [-6, -6.5], [6, -6.5], [9.5, -2.5], [9.5, 2.5],
    [6, 6.5], [0, 5.2], [-6, 6.5], [-9.5, 2.5], [-9.5, -2.5]
  ],
  fig8: [
    [-8, -5.5], [-2, -5.5], [2, 5.5], [8, 5.5], [9.5, 0],
    [8, -5.5], [2, -5.5], [-2, 5.5], [-8, 5.5], [-9.5, 0]
  ]
};

export function loadProfile() {
  return {
    name: localStorage.getItem('microdrift_name') || 'PILOT',
    carType: localStorage.getItem('microdrift_car') || 'drift',
    trackType: 'circuit',
    bodyColor: localStorage.getItem('microdrift_body') || '#00f5ff',
    rimColor: localStorage.getItem('microdrift_rim') || '#ffffff',
    rocketColor: localStorage.getItem('microdrift_rocket') || '#ff5500',
    xp: Number(localStorage.getItem('microdrift_xp') || 0),
    serverUrl: localStorage.getItem('microdrift_server') || ''
  };
}

export function saveProfile(profile) {
  localStorage.setItem('microdrift_name', profile.name);
  localStorage.setItem('microdrift_car', profile.carType);
  localStorage.setItem('microdrift_body', profile.bodyColor);
  localStorage.setItem('microdrift_rim', profile.rimColor);
  localStorage.setItem('microdrift_rocket', profile.rocketColor);
  localStorage.setItem('microdrift_xp', String(profile.xp));
  localStorage.setItem('microdrift_server', profile.serverUrl || '');
}
