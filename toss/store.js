// This is a local QA build. Never read the unprefixed game, identity or order keys.
const key = name => 'balldozer:toss-qa:v1:' + name;
window.qaStore = Object.freeze({
  getItem: name => localStorage.getItem(key(name)),
  setItem: (name, value) => localStorage.setItem(key(name), value),
  removeItem: name => localStorage.removeItem(key(name)),
});
