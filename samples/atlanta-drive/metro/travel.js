// The destinations panel is shared by the cities (samples/shared/travel); Atlanta's own names.
import { travelControls as controls } from '../../shared/travel/travel.js';

export const travelControls = (game, mini) => controls(game, mini, { title: 'Metro Atlanta', names: { Downtown: 'Downtown Atlanta' } });
