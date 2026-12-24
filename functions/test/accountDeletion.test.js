"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { collectAccountFamilyUids, commitDeletes } = require("../accountDeletion");

function snapshot(id, data) {
  return { id, exists: data !== undefined, data: () => data, ref: { id } };
}

function makeFamilyDb(seed) {
  const users = new Map(Object.entries(seed));
  const deleted = [];
  return {
    users,
    deleted,
    db: {
      collection(name) {
        assert.equal(name, "users");
        return {
          doc(id) {
            return {
              id,
              async get() { return snapshot(id, users.get(id)); },
            };
          },
          where(field, op, value) {
            assert.equal(op, "==");
            return {
              limit() {
                return {
                  async get() {
                    const docs = [...users.entries()]
                      .filter(([, data]) => data?.[field] === value)
                      .map(([id, data]) => snapshot(id, data));
                    return { docs };
                  },
                };
              },
            };
          },
        };
      },
      batch() {
        const refs = [];
        return {
          delete(ref) { refs.push(ref); },
          async commit() { refs.forEach((ref) => deleted.push(ref.id)); },
        };
      },
    },
  };
}

test("legacy migration and superseded branches are collected from the live uid", async () => {
  const { db } = makeFamilyDb({
    a: { migrated_to: "b" },
    b: { migrated_to: "c" },
    c: { coins: 10 },
    d: { superseded_by: "c" },
    unrelated: { coins: 99 },
  });
  const family = await collectAccountFamilyUids(db, "c");
  assert.deepEqual(new Set(family), new Set(["a", "b", "c", "d"]));
});

test("cycles terminate and each uid is returned once", async () => {
  const { db } = makeFamilyDb({
    a: { migrated_to: "b" },
    b: { migrated_to: "a" },
  });
  const family = await collectAccountFamilyUids(db, "a");
  assert.deepEqual(new Set(family), new Set(["a", "b"]));
});

test("delete batches honor the configured page size", async () => {
  const { db, deleted } = makeFamilyDb({});
  const refs = Array.from({ length: 9 }, (_, index) => ({ id: `d${index}` }));
  assert.equal(await commitDeletes(db, refs, 4), 9);
  assert.deepEqual(deleted, refs.map((ref) => ref.id));
});
