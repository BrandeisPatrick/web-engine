// #region howto:pilot
// pilot.mjs, beside index.html: plays the game by its state, for `web-engine play --pilot` and `web-engine test`
export default (s) => {
  if (s.finished) return 'stop';
  const keys = s.speed < 14 ? ['drive'] : [];                     // m/s: slow enough to turn in time
  if (s.gateLeft > 0.04) keys.push('left'); else if (s.gateLeft < -0.04) keys.push('right');
  return keys.join('+') || 'wait';
};
// #endregion howto:pilot
