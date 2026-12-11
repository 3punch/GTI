import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createWorld, HALF, CELL } from '../src/game/world.js';

test('city leaves intersections and generated destinations accessible', () => {
  const world = createWorld(new THREE.Scene());
  assert.equal(world.collides(0, 0), false);
  for (let i = 0; i < 200; i++) {
    const point = world.randomRoad();
    assert.equal(world.collides(point.x, point.z, 0.5), false);
  }
  assert.equal(world.collides(HALF + CELL, 0), true);
});

test('buildings have solid collision and do not overlap one another', () => {
  const world = createWorld(new THREE.Scene());
  assert.ok(world.buildings.length > 20);
  for (const [i, building] of world.buildings.entries()) {
    assert.equal(world.collides(building.x, building.z), true);
    for (const other of world.buildings.slice(i + 1)) {
      assert.ok(Math.abs(building.x-other.x) >= (building.w+other.w)/2 || Math.abs(building.z-other.z) >= (building.d+other.d)/2);
    }
  }
});
