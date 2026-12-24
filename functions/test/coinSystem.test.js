"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { DEFAULT_ECONOMY, initialGemsForEconomy } = require("../coinSystem");

test("a brand-new account receives exactly five starter gems", () => {
  assert.equal(DEFAULT_ECONOMY.starting_gems, 5);
  assert.equal(initialGemsForEconomy(false, {}, DEFAULT_ECONOMY), 5);
});

test("an existing account never receives the starter grant retroactively", () => {
  assert.equal(initialGemsForEconomy(true, {}, DEFAULT_ECONOMY), 0);
  assert.equal(initialGemsForEconomy(true, { coins: 20 }, DEFAULT_ECONOMY), 0);
  assert.equal(initialGemsForEconomy(true, { gems: 12 }, DEFAULT_ECONOMY), 12);
});

test("a Toss login-only bootstrap document still counts as a new account", () => {
  const bootstrap = { tossUserKey: "user-key", tossLoginLinkedAt: { seconds: 1 } };
  assert.equal(initialGemsForEconomy(true, bootstrap, DEFAULT_ECONOMY), 5);
  assert.equal(initialGemsForEconomy(true, { ...bootstrap, name: "Player" }, DEFAULT_ECONOMY), 0);
});

test("starter gem config is integer-clamped and fails closed", () => {
  assert.equal(initialGemsForEconomy(false, {}, { starting_gems: 5.9 }), 5);
  assert.equal(initialGemsForEconomy(false, {}, { starting_gems: -5 }), 0);
  assert.equal(initialGemsForEconomy(false, {}, { starting_gems: "invalid" }), 0);
});
