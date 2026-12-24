// Every street stays available for routing, but phones build the 3D scene round the car only (samples/shared/travel/area.js;
// the sizes: mobile.js, atl.area). Atlanta downloads its whole map and cuts the area out of it.
import { areaDrive } from '../../shared/travel/area.js';

export const recoveryDrive = (game, saved) => areaDrive(game, { key: 'atlantaDrive', saved, area: game.S.atl.area, retry: game.S.atl.retry });
