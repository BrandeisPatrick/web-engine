import { start } from './road.js';

let road;
self.onmessage = ({ data: { type, canvas, data } }) => {
  if (type === 'start') road = start(canvas, data, frame => self.postMessage(frame));
  else road?.receive(type, data);
};
